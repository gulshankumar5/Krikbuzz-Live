import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { User } from '../models/User.js';
import { BUCKETS, predictionPoints } from './score.js';

export class PredictionError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function currentPosition(matchId) {
  const last = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
  if (!last) return { loop: 1, innings: 1, over: 0 };
  if (!last.inningsEnd) return { loop: last.loop, innings: last.innings, over: last.over };
  return last.innings === 1 ? { loop: last.loop, innings: 2, over: 0 } : { loop: last.loop + 1, innings: 1, over: 0 };
}

export async function nextOver(matchId, oversPerInnings) {
  const pos = await currentPosition(matchId);
  if (pos.over + 1 <= oversPerInnings) return { loop: pos.loop, innings: pos.innings, over: pos.over + 1 };
  if (pos.innings === 1) return { loop: pos.loop, innings: 2, over: 1 };
  return null;
}

export async function submitPrediction({ userId, matchId, innings, over, bucket, oversPerInnings }) {
  const innNum = Number(innings);
  const overNum = Number(over);
  if (!BUCKETS.includes(bucket)) throw new PredictionError(400, 'bucket must be 0-5, 6-10, or 11+');
  if (![1, 2].includes(innNum)) throw new PredictionError(400, 'innings must be 1 or 2');
  if (!Number.isInteger(overNum) || overNum < 1 || overNum > oversPerInnings) {
    throw new PredictionError(400, `over must be an integer between 1 and ${oversPerInnings}`);
  }

  const pos = await currentPosition(matchId);
  const notStarted = innNum > pos.innings || (innNum === pos.innings && overNum > pos.over);
  if (!notStarted) throw new PredictionError(409, 'Predictions for this over are locked');

  const key = { matchId, loop: pos.loop, innings: innNum, over: overNum };
  let pred;
  try {
    pred = await Prediction.create({ userId, bucket, ...key });
  } catch (err) {
    if (err.code === 11000) throw new PredictionError(409, 'You already submitted a prediction for this over');
    throw err;
  }

  if (await Ball.exists(key)) {
    await Prediction.deleteOne({ _id: pred._id });
    throw new PredictionError(409, 'Predictions for this over are locked');
  }
  return pred;
}

async function overOutcome({ matchId, loop, innings, over }) {
  const balls = await Ball.find({ matchId, loop, innings, over }, 'runs legal').lean();
  const legal = balls.filter((b) => b.legal).length;
  const inningsEnded = await Ball.exists({ matchId, loop, innings, inningsEnd: true });
  const laterLoop = await Ball.exists({ matchId, loop: { $gt: loop } });
  if (legal < 6 && !inningsEnded && !laterLoop) return null;
  return { runs: balls.reduce((s, b) => s + b.runs, 0), bowled: balls.length > 0 };
}

export async function scorePending(matchId) {
  const keys = await Prediction.aggregate([
    { $match: { matchId, scored: false } },
    { $group: { _id: { loop: '$loop', innings: '$innings', over: '$over' } } },
  ]);
  let scoredAny = false;
  for (const { _id } of keys) {
    const outcome = await overOutcome({ matchId, ..._id });
    if (!outcome) continue;
    const preds = await Prediction.find({ matchId, ..._id, scored: false });
    for (const p of preds) {
      const points = outcome.bowled ? predictionPoints(p.bucket, outcome.runs) : 0;
      const res = await Prediction.updateOne(
        { _id: p._id, scored: false },
        { $set: { scored: true, points, actualRuns: outcome.runs } }
      );
      scoredAny ||= res.modifiedCount === 1;
    }
  }
  return scoredAny;
}

export function streakOf(pointsNewestFirst) {
  const miss = pointsNewestFirst.findIndex((p) => p === 0);
  return miss === -1 ? pointsNewestFirst.length : miss;
}

export async function leaderboard(matchId, limit = 20) {
  const rows = await Prediction.aggregate([
    { $match: { matchId, scored: true } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        played: { $sum: 1 },
        exact: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
        recentPoints: { $push: '$points' },
      },
    },
    { $sort: { points: -1, exact: -1, _id: 1 } },
    { $limit: limit },
  ]);
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) } }, 'name').lean();
  const names = new Map(users.map((u) => [String(u._id), u.name]));
  return rows.map((r, i) => ({
    rank: i + 1,
    userId: String(r._id),
    name: names.get(String(r._id)) ?? 'Fan',
    points: r.points,
    played: r.played,
    exact: r.exact,
    streak: streakOf(r.recentPoints || []),
  }));
}

export async function myPredictions(matchId, userId, limit = 15) {
  const rows = await Prediction.find({ matchId, userId }).sort({ createdAt: -1 }).limit(limit).lean();
  return rows.map((p) => ({
    loop: p.loop,
    innings: p.innings,
    over: p.over,
    bucket: p.bucket,
    status: p.scored ? 'scored' : 'pending',
    points: p.points,
    actualRuns: p.actualRuns,
  }));
}

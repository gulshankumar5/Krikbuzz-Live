import { Ball, ballToJson } from '../models/Ball.js';
import { InningsSummary, summaryToJson } from '../models/InningsSummary.js';
import { deriveMatch } from './score.js';
import { demoMatchInfo, MATCH_ID } from './matchData.js';
import { getRealMatches, getRealMatchEntry } from './sportmonksSync.js';

export const isKnownMatch = (id) => id === MATCH_ID || Boolean(getRealMatchEntry(id));

export async function listAllMatches(oversPerInnings) {
  const demo = demoMatchInfo(oversPerInnings);
  const last = await Ball.findOne({ matchId: MATCH_ID }).sort({ seq: -1 }).lean();
  if (last) {
    const team = demo.teams[(last.innings - 1) % 2];
    demo.liveSummary = {
      team: team.short,
      runs: last.totalRuns,
      wickets: last.totalWickets,
      overs: `${Math.floor(last.totalLegalBalls / 6)}.${last.totalLegalBalls % 6}`,
    };
  }

  const real = getRealMatches();
  const realLive = real.filter((m) => m.status === 'LIVE' || m.status === 'TOSS');
  const realOther = real.filter((m) => m.status !== 'LIVE' && m.status !== 'TOSS');

  // Real LIVE/TOSS matches first -> Demo Match -> Recent/Result matches
  return [...realLive, demo, ...realOther];
}

export const ballCursor = (matchId, since) =>
  Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean().batchSize(1000).cursor();

export async function* ballStream(matchId, since) {
  const cursor = ballCursor(matchId, since);
  try {
    for (let doc = await cursor.next(); doc; doc = await cursor.next()) {
      yield ballToJson(doc);
    }
  } finally {
    await cursor.close().catch(() => {});
  }
}

export async function getSnapshot(matchId, oversPerInnings) {
  const realEntry = getRealMatchEntry(matchId);
  if (realEntry) return realEntry.snapshot;

  const match = demoMatchInfo(oversPerInnings);
  const last = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
  if (!last) {
    return {
      match,
      lastSeq: 0,
      loop: null,
      balls: [],
      innings: [],
      current: null,
      target: null,
      chase: null,
      result: null,
      winProbTeam1: 50,
      currentStriker: null,
      currentBowler: null,
      summaries: [],
    };
  }
  const balls = (await Ball.find({ matchId, loop: last.loop }).sort({ seq: 1 }).lean()).map(ballToJson);
  const { inningsBalls, ...derived } = deriveMatch(balls, match.teams, oversPerInnings);
  const summaries = (await InningsSummary.find({ matchId, loop: last.loop }).sort({ innings: 1 }).lean()).map(summaryToJson);
  return { match, lastSeq: last.seq, loop: last.loop, balls, summaries, ...derived };
}

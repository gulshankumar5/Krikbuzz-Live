import { Ball } from '../models/Ball.js';
import { battingTeam } from './matchData.js';
import { leaderboard, scorePending } from './predictions.js';
import { generateBallCommentary, saveCommentary, templateLine } from './commentary.js';
import { buildSummary, saveSummary } from './summary.js';

const overJustFinished = (b) => (b.legal && b.totalLegalBalls % 6 === 0) || b.inningsEnd;

export function wireBallEvents({ simulator, hub, llm, push }) {
  const jobs = new Set();
  let scoringChain = Promise.resolve();

  const track = (promise) => {
    jobs.add(promise);
    promise.finally(() => jobs.delete(promise));
  };

  simulator.events.on('ball', (ball) => {
    hub.broadcast(ball.matchId, { type: 'ball', ...ball });

    const fallback = templateLine(ball);
    const commJob = (async () => {
      const useLlm = hub.clientCount(ball.matchId) > 0 ? llm : null;
      const { text, source } = await generateBallCommentary(ball, { llm: useLlm });
      await saveCommentary(ball.matchId, ball.seq, text);
      hub.broadcast(ball.matchId, { type: 'commentary', seq: ball.seq, text, source });
    })().catch(async () => {
      await saveCommentary(ball.matchId, ball.seq, fallback).catch(() => {});
    });
    track(commJob);

    if (ball.wicket && push?.enabled) {
      track(push.notifyWicket(ball).catch(() => {}));
    }

    if (overJustFinished(ball)) {
      scoringChain = scoringChain
        .then(async () => {
          if (await scorePending(ball.matchId)) {
            hub.broadcast(ball.matchId, { type: 'leaderboard', leaderboard: await leaderboard(ball.matchId, 20) });
          }
        })
        .catch((err) => console.error('[Predictions]', err.message));
    }

    if (ball.inningsEnd) {
      const sumJob = (async () => {
        const balls = await Ball.find({ matchId: ball.matchId, loop: ball.loop, innings: ball.innings }).sort({ seq: 1 }).lean();
        const useLlm = hub.clientCount(ball.matchId) > 0 ? llm : null;
        const summary = await saveSummary(
          ball.matchId,
          ball.loop,
          ball.innings,
          await buildSummary(balls, battingTeam(ball.innings).name, { llm: useLlm })
        );
        hub.broadcast(ball.matchId, { type: 'summary', summary });
      })().catch((err) => console.error('[Summary]', err.message));
      track(sumJob);
    }
  });

  return { idle: () => Promise.all([scoringChain, ...jobs]) };
}

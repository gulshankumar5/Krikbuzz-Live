import { EventEmitter } from 'node:events';
import { Ball, ballToJson } from '../models/Ball.js';
import { battingTeam, bowlingTeam, MATCH_ID } from './matchData.js';

export function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const newState = (loop, innings, target = null) => ({
  loop, innings, target, runs: 0, wickets: 0, legalBalls: 0, striker: 0, nonStriker: 1, nextIn: 2,
});

const runsRun = (b) =>
  b.extraType === 'wide' ? Math.max(0, b.extraRuns - 1) : b.extraType === 'bye' || b.extraType === 'legbye' ? b.extraRuns : b.batRuns;

export function applyBall(state, b) {
  const s = {
    ...state,
    runs: state.runs + b.runs,
    legalBalls: state.legalBalls + (b.legal ? 1 : 0),
    wickets: state.wickets + (b.wicket ? 1 : 0),
  };
  if (b.wicket) s.striker = s.nextIn++;
  if (runsRun(b) % 2 === 1) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  if (b.legal && s.legalBalls % 6 === 0) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  return s;
}

export const inningsOver = (s, oversPerInnings) =>
  s.legalBalls >= oversPerInnings * 6 || s.wickets >= 10 || (s.innings === 2 && s.target !== null && s.runs >= s.target);

const RUN_TABLE = [[0.30, 0], [0.60, 1], [0.72, 2], [0.74, 3], [0.90, 4], [1, 6]];
const pickRuns = (rng) => RUN_TABLE.find(([p]) => rng() < p)[1];
const DISMISSALS = ['bowled', 'caught', 'caught', 'lbw', 'run out'];

export function makeDelivery(rng) {
  const r = rng();
  if (r < 0.04) return { legal: false, extraType: 'wide', batRuns: 0, extraRuns: 1, wicket: false };
  if (r < 0.065) return { legal: false, extraType: 'noball', batRuns: pickRuns(rng), extraRuns: 1, wicket: false };
  if (r < 0.085) return { legal: true, extraType: 'bye', batRuns: 0, extraRuns: 1, wicket: false };
  if (r < 0.105) return { legal: true, extraType: 'legbye', batRuns: 0, extraRuns: 1, wicket: false };
  if (rng() < 0.06) {
    return { legal: true, extraType: null, batRuns: 0, extraRuns: 0, wicket: true, dismissal: DISMISSALS[Math.floor(rng() * DISMISSALS.length)] };
  }
  return { legal: true, extraType: null, batRuns: pickRuns(rng), extraRuns: 0, wicket: false };
}

export function createSimulator({ matchId = MATCH_ID, intervalMs = 2500, oversPerInnings = 5, rng = Math.random } = {}) {
  const events = new EventEmitter();
  let state = null;
  let seq = 0;
  let timer = null;
  let queue = Promise.resolve();

  const nextInnings = (s, finalRuns) => (s.innings === 1 ? newState(s.loop, 2, finalRuns + 1) : newState(s.loop + 1, 1));

  async function init() {
    const last = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
    if (!last) { state = newState(1, 1); seq = 0; return; }
    seq = last.seq;
    const inningsBalls = await Ball.find({ matchId, loop: last.loop, innings: last.innings }).sort({ seq: 1 }).lean();
    let target = null;
    if (last.innings === 2) {
      const firstEnd = await Ball.findOne({ matchId, loop: last.loop, innings: 1 }).sort({ seq: -1 }).lean();
      target = firstEnd ? firstEnd.totalRuns + 1 : null;
    }
    state = inningsBalls.reduce(applyBall, newState(last.loop, last.innings, target));
    if (last.inningsEnd) state = nextInnings(state, last.totalRuns);
  }

  async function bowlNow(override = null, attempt = 0) {
    if (!state) await init();
    const delivery = override || makeDelivery(rng);
    const legalBefore = state.legalBalls;
    const batters = battingTeam(state.innings).players;
    const bowlers = bowlingTeam(state.innings).players.slice(-5);
    const totalRunsOnBall = (delivery.batRuns || 0) + (delivery.extraRuns || 0);
    const after = applyBall(state, { ...delivery, runs: totalRunsOnBall });
    const over = Math.floor(legalBefore / 6) + 1;

    const doc = {
      matchId,
      seq: seq + 1,
      loop: state.loop,
      innings: state.innings,
      over,
      ball: (legalBefore % 6) + 1,
      legal: Boolean(delivery.legal),
      batRuns: delivery.batRuns || 0,
      extraRuns: delivery.extraRuns || 0,
      extraType: delivery.extraType || null,
      runs: totalRunsOnBall,
      wicket: Boolean(delivery.wicket),
      dismissal: delivery.wicket ? delivery.dismissal || 'caught' : null,
      batter: batters[state.striker % batters.length],
      bowler: bowlers[(over - 1) % bowlers.length],
      totalRuns: after.runs,
      totalWickets: after.wickets,
      totalLegalBalls: after.legalBalls,
      inningsEnd: inningsOver(after, oversPerInnings),
    };

    let saved;
    try {
      saved = await Ball.create(doc);
    } catch (err) {
      if (err.code !== 11000 || attempt >= 3) throw err;
      state = null;
      return bowlNow(override, attempt + 1);
    }

    seq = saved.seq;
    state = saved.inningsEnd ? nextInnings(after, after.runs) : after;
    const json = ballToJson(saved);
    events.emit('ball', json);
    return json;
  }

  const bowl = (override = null) => {
    const run = () => bowlNow(override);
    queue = queue.then(run, run);
    return queue;
  };

  return {
    events,
    init,
    bowl,
    oversPerInnings,
    start() {
      if (timer) return;
      timer = setInterval(() => bowl().catch((e) => console.error('[Simulator]', e.message)), intervalMs);
      timer.unref();
    },
    stop() { clearInterval(timer); timer = null; },
    reset() { queue = queue.then(() => { state = null; }, () => { state = null; }); },
    lastSeq: () => seq,
  };
}

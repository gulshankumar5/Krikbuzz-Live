import { Ball } from '../models/Ball.js';

const pick = (list, seq) => list[seq % list.length];
const surname = (name) => (name ? name.split(' ').slice(1).join(' ') || name : 'Batter');

const DOT = ['Defended solidly back down the pitch.', 'Beaten just outside off stump — dot ball.', 'Straight to the cover fielder, no run.', 'Tight line and length, respectfully defended.'];
const ONE = ['Worked neatly into the gap for a single.', 'Pushed into the leg side to rotate the strike.', 'Quick single taken with sharp calling.'];
const TWO = ['Placed into the deep pocket and they race back for two.', 'Great running between the wickets for a couple.'];
const THREE = ['Three runs! Cut off right near the boundary cushion.'];
const FOUR = ['cracks it through the gap for FOUR!', 'punches it crisply to the rope for FOUR!', 'drives it along the carpet for FOUR!'];
const SIX = ['launches it cleanly over the ropes for SIX!', 'picks the length early and clears the fence for SIX!'];

export function templateLine(b) {
  const who = surname(b.batter);
  const bowler = surname(b.bowler);
  if (b.wicket) {
    return `OUT! ${b.batter || 'Batter'} is ${b.dismissal || 'out'}${b.dismissal === 'run out' ? '' : `, ${bowler} strikes`}. ${b.totalRuns}/${b.totalWickets}.`;
  }
  if (b.extraType === 'wide') return `Wide from ${bowler}, ${b.extraRuns} extra added.`;
  if (b.extraType === 'noball') return `No-ball from ${bowler}${b.batRuns ? ` and ${who} takes ${b.batRuns} off it` : ''}! Free hit next.`;
  if (b.extraType === 'bye') return `Beats batter and keeper, ${b.extraRuns} bye(s).`;
  if (b.extraType === 'legbye') return `Off the pad for ${b.extraRuns} leg bye(s).`;
  if (b.batRuns === 6) return `SIX! ${who} ${pick(SIX, b.seq)}`;
  if (b.batRuns === 4) return `FOUR! ${who} ${pick(FOUR, b.seq)}`;
  if (b.batRuns === 3) return pick(THREE, b.seq);
  if (b.batRuns === 2) return pick(TWO, b.seq);
  if (b.batRuns === 1) return pick(ONE, b.seq);
  return pick(DOT, b.seq);
}

const WORD_NUMBERS = {
  zero: 0, one: 1, single: 1, two: 2, couple: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifty: 50, hundred: 100, century: 100,
};

export function allowedNumbers(b) {
  const set = new Set([b.runs, b.batRuns, b.extraRuns, b.totalRuns, b.totalWickets, b.ball, b.over, b.over - 1, b.totalLegalBalls]);
  if (b.legal) set.add(b.totalLegalBalls % 6);
  if (b.wicket) set.add(1);
  if (b.batRuns === 4) set.add(4);
  if (b.batRuns === 6) set.add(6);
  return set;
}

export function numbersGrounded(text, allowed) {
  const digits = (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const words = (text.toLowerCase().match(/[a-z]+/g) || []).filter((w) => w in WORD_NUMBERS).map((w) => WORD_NUMBERS[w]);
  return [...digits, ...words].every((x) => allowed.has(x));
}

export function isGrounded(line, ball) {
  if (!line || line.length > 200 || /\n/.test(line)) return false;
  return numbersGrounded(line, allowedNumbers(ball));
}

const SYSTEM = `Write ONE vivid cricket broadcast commentary sentence (max 20 words) strictly from the provided delivery JSON.
NEVER mention any number, career stat, or player not present in the JSON. No emojis or hashtags.`;

export async function generateBallCommentary(ball, { llm, timeoutMs = 4500 } = {}) {
  const fallback = templateLine(ball);
  if (!llm?.enabled) return { text: fallback, source: 'template' };

  const facts = {
    over: ball.label, bowler: ball.bowler, batter: ball.batter,
    runs_total: ball.runs, runs_off_bat: ball.batRuns,
    extra: ball.extraType, extra_runs: ball.extraRuns,
    wicket: ball.wicket, dismissal: ball.dismissal,
    score_after: `${ball.totalRuns}/${ball.totalWickets}`,
  };

  try {
    const raw = await llm.generate({ system: SYSTEM, prompt: JSON.stringify(facts), timeoutMs, temperature: 0.7, maxTokens: 60 });
    const line = raw.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
    if (isGrounded(line, ball)) return { text: line, source: 'ai' };
  } catch {
    // fallback quietly
  }
  return { text: fallback, source: 'template' };
}

export const saveCommentary = (matchId, seq, text) => Ball.updateOne({ matchId, seq }, { $set: { commentary: text } });

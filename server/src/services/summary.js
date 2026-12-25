import { InningsSummary, summaryToJson } from '../models/InningsSummary.js';
import { computeInnings } from './score.js';
import { numbersGrounded } from './commentary.js';

const plural = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;

export function inningsFacts(balls, team) {
  const inn = computeInnings(balls);
  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs)[0] || { name: 'None', runs: 0, balls: 0 };
  const bestBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] || { name: 'None', wickets: 0, runs: 0 };
  const byOver = new Map();
  for (const b of balls) byOver.set(b.over, (byOver.get(b.over) || 0) + b.runs);
  const [bigOver, bigOverRuns] = [...byOver.entries()].sort((a, b) => b[1] - a[1])[0] || [1, 0];

  return {
    team,
    total: `${inn.runs}/${inn.wickets}`,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    topBatter: { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls },
    bestBowler: { name: bestBowler.name, wickets: bestBowler.wickets, runs: bestBowler.runs },
    fours: balls.filter((b) => b.batRuns === 4).length,
    sixes: balls.filter((b) => b.batRuns === 6).length,
    mostExpensiveOver: { over: bigOver, runs: bigOverRuns },
  };
}

export function templateSummary(f) {
  return {
    headline: `${f.team} finished on ${f.total} in ${f.overs} overs (RR ${f.runRate.toFixed(2)}).`,
    highlights: [
      `${f.topBatter.name} top-scored with ${f.topBatter.runs} off ${plural(f.topBatter.balls, 'ball')}.`,
      f.bestBowler.wickets > 0
        ? `${f.bestBowler.name} led the bowling with ${plural(f.bestBowler.wickets, 'wicket')} for ${f.bestBowler.runs}.`
        : `${f.bestBowler.name} was the tightest bowler, conceding ${f.bestBowler.runs}.`,
      `Boundary count: ${plural(f.fours, 'four')} and ${plural(f.sixes, 'six', 'sixes')}; over ${f.mostExpensiveOver.over} went for ${plural(f.mostExpensiveOver.runs, 'run')}.`,
    ],
  };
}

const SYSTEM = `Summarize this finished cricket innings strictly from the JSON facts.
NEVER add any number or player not present in the JSON.
Reply with JSON only: {"headline": "one sentence", "highlights": ["...", "...", "..."]} with exactly 3 highlights.`;

const numbersIn = (facts) => new Set((JSON.stringify(facts).match(/\d+(?:\.\d+)?/g) || []).map(Number));

export async function buildSummary(balls, team, { llm, timeoutMs = 6000 } = {}) {
  const facts = inningsFacts(balls, team);
  if (llm?.enabled) {
    try {
      const raw = await llm.generate({ system: SYSTEM, prompt: JSON.stringify(facts), json: true, timeoutMs, temperature: 0.5, maxTokens: 220 });
      const out = JSON.parse(raw);
      const allowed = numbersIn(facts);
      const ok =
        typeof out?.headline === 'string' &&
        Array.isArray(out?.highlights) &&
        out.highlights.length === 3 &&
        [out.headline, ...out.highlights].every((t) => typeof t === 'string' && t.length > 0 && t.length < 240 && numbersGrounded(t, allowed));
      if (ok) return { headline: out.headline, highlights: out.highlights, source: 'ai' };
    } catch {
      // fall back to template
    }
  }
  return { ...templateSummary(facts), source: 'template' };
}

export async function saveSummary(matchId, loop, innings, summary) {
  const saved = await InningsSummary.findOneAndUpdate(
    { matchId, loop, innings },
    { $setOnInsert: summary },
    { upsert: true, new: true }
  );
  return summaryToJson(saved);
}

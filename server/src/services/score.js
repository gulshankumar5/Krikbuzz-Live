// Shared pure cricket scoring engine (imported by BOTH server and client)

export const oversText = (legalBalls) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

const round2 = (n) => Math.round(n * 100) / 100;

export const runRate = (runs, legalBalls) => (legalBalls === 0 ? 0 : round2((runs * 6) / legalBalls));

export const BUCKETS = ['0-5', '6-10', '11+'];

export const bucketFor = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');

export function predictionPoints(predicted, actualRuns) {
  const p = BUCKETS.indexOf(predicted);
  const a = BUCKETS.indexOf(bucketFor(actualRuns));
  if (p < 0 || a < 0) return 0;
  const gap = Math.abs(p - a);
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
}

export function computeInnings(allBalls) {
  const balls = [...allBalls].sort((a, b) => a.seq - b.seq);
  const batters = new Map();
  const bowlers = new Map();
  const fallOfWickets = [];
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;

  for (const b of balls) {
    runs += b.runs || 0;
    extras += b.extraRuns || 0;
    if (b.legal) legalBalls += 1;
    if (b.wicket) {
      wickets += 1;
      fallOfWickets.push({
        wicket: wickets,
        runs,
        over: b.label || `${Math.max(0, b.over - 1)}.${b.ball}`,
        batter: b.batter || 'Batter',
        dismissal: b.dismissal || 'out',
      });
    }

    if (b.batter) {
      const bat = batters.get(b.batter) || {
        name: b.batter,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: null,
      };
      batters.set(b.batter, bat);
      if (b.extraType !== 'wide') bat.balls += 1;
      bat.runs += b.batRuns || 0;
      if (b.batRuns === 4) bat.fours += 1;
      if (b.batRuns === 6) bat.sixes += 1;
      if (b.wicket) {
        bat.out = true;
        bat.dismissal = b.dismissal || 'out';
      }
    }

    if (b.bowler) {
      const bowl = bowlers.get(b.bowler) || { name: b.bowler, legalBalls: 0, runs: 0, wickets: 0 };
      bowlers.set(b.bowler, bowl);
      if (b.legal) bowl.legalBalls += 1;
      bowl.runs += b.extraType === 'bye' || b.extraType === 'legbye' ? 0 : b.runs || 0;
      if (b.wicket && b.dismissal !== 'run out') bowl.wickets += 1;
    }
  }

  return {
    runs,
    wickets,
    legalBalls,
    overs: oversText(legalBalls),
    runRate: runRate(runs, legalBalls),
    extras,
    fallOfWickets,
    batters: [...batters.values()],
    bowlers: [...bowlers.values()].map((x) => ({ ...x, overs: oversText(x.legalBalls) })),
  };
}

export function partnership(inningsBalls) {
  let runs = 0;
  let balls = 0;
  for (let i = inningsBalls.length - 1; i >= 0 && !inningsBalls[i].wicket; i--) {
    runs += inningsBalls[i].runs || 0;
    if (inningsBalls[i].legal) balls += 1;
  }
  return { runs, balls };
}

export function currentOverBalls(inningsBalls) {
  const last = inningsBalls[inningsBalls.length - 1];
  return last ? inningsBalls.filter((b) => b.over === last.over) : [];
}

export function matchResult(first, second, teams) {
  if (!first || !second) return null;
  const target = first.runs + 1;
  if (second.runs >= target) return `${teams[1].name} won by ${10 - second.wickets} wickets`;
  if (second.runs === first.runs) return 'Match tied';
  return `${teams[0].name} won by ${first.runs - second.runs} runs`;
}

export function winProbability(first, second, oversPerInnings) {
  if (!first) return 50;
  if (!second) {
    const parRate = 8.5;
    const diff = (first.runRate - parRate) * 4 - first.wickets * 3.5;
    return Math.round(Math.min(85, Math.max(15, 50 + diff)));
  }
  const target = first.runs + 1;
  if (second.finished) {
    if (second.runs >= target) return 0;
    if (second.runs === first.runs) return 50;
    return 100;
  }
  const ballsLeft = Math.max(1, oversPerInnings * 6 - second.legalBalls);
  const need = Math.max(0, target - second.runs);
  const rrr = (need * 6) / ballsLeft;
  const wicketsInHand = 10 - second.wickets;
  const advantageTeam2 = (9.5 - rrr) * 6 + (wicketsInHand - 5) * 4;
  const team2Pct = Math.min(95, Math.max(5, 50 + advantageTeam2));
  return Math.round(100 - team2Pct);
}

export function deriveMatch(loopBalls, teams, oversPerInnings) {
  const innings = [1, 2]
    .map((n) => loopBalls.filter((b) => b.innings === n))
    .filter((balls) => balls.length)
    .map((balls) => ({
      innings: balls[0].innings,
      ...computeInnings(balls),
      finished: Boolean(balls[balls.length - 1].inningsEnd),
      balls,
    }));

  const [first, second] = innings;
  const target = first?.finished ? first.runs + 1 : null;
  const ballsLeft = second ? Math.max(0, oversPerInnings * 6 - second.legalBalls) : 0;

  const latestInningsBalls = innings.at(-1)?.balls || [];
  const latestBall = latestInningsBalls.at(-1) || null;

  return {
    current: innings.length ? innings[innings.length - 1].innings : null,
    target,
    chase:
      second && !second.finished && target
        ? {
            need: Math.max(0, target - second.runs),
            ballsLeft,
            requiredRate: runRate(Math.max(0, target - second.runs), ballsLeft),
          }
        : null,
    result: second?.finished ? matchResult(first, second, teams) : null,
    winProbTeam1: winProbability(first, second, oversPerInnings),
    currentStriker: latestBall?.batter || null,
    currentBowler: latestBall?.bowler || null,
    innings: innings.map(({ balls, ...stats }) => stats),
    inningsBalls: innings.map((i) => i.balls),
  };
}

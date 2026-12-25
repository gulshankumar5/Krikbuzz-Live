import { Ball, ballToJson } from '../models/Ball.js';
import { runRate } from './score.js';

const liveCache = new Map();
let cachedFixtures = [];
let fixturesFetchedAt = 0;
const FIXTURES_CACHE_MS = 5 * 60_000;

const COUNTRY_FLAG_MAP = {
  IND: 'in', INDIA: 'in',
  AUS: 'au', AUSTRALIA: 'au',
  SL: 'lk', 'SRI LANKA': 'lk',
  PAK: 'pk', PAKISTAN: 'pk',
  ENG: 'gb-eng', ENGLAND: 'gb-eng',
  SA: 'za', 'SOUTH AFRICA': 'za',
  NZ: 'nz', 'NEW ZEALAND': 'nz',
  BAN: 'bd', BANGLADESH: 'bd',
  AFG: 'af', AFGHANISTAN: 'af',
  IRE: 'ie', IRELAND: 'ie',
  ZIM: 'zw', ZIMBABWE: 'zw',
  SCO: 'gb-sct', SCOTLAND: 'gb-sct',
  NED: 'nl', NETHERLANDS: 'nl',
  USA: 'us', UAE: 'ae', NEP: 'np', NEPAL: 'np', OMA: 'om', OMAN: 'om', NAM: 'na',
};

function resolveTeamFlag(teamObj, code, name) {
  if (teamObj?.image_path && /^https?:\/\//.test(teamObj.image_path) && !/placeholder/i.test(teamObj.image_path)) {
    return teamObj.image_path;
  }
  const keyCode = String(code || '').toUpperCase();
  const keyName = String(name || '').toUpperCase();
  const iso = COUNTRY_FLAG_MAP[keyCode] || COUNTRY_FLAG_MAP[keyName];
  return iso ? `https://flagcdn.com/w80/${iso}.png` : null;
}

export function getRealMatches() {
  return [...liveCache.values()].map((x) => x.match);
}

export function getRealMatchEntry(id) {
  return liveCache.get(id) || null;
}

const playerName = (obj, fallbackMap, id) => {
  if (obj?.fullname) return obj.fullname;
  if (obj?.firstname || obj?.lastname) return [obj.firstname, obj.lastname].filter(Boolean).join(' ');
  if (obj?.name) return obj.name;
  if (id && fallbackMap.has(id)) return fallbackMap.get(id);
  return null;
};

const isoDate = (offsetDays) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

function cleanNoteText(text) {
  if (!text) return '';
  return String(text)
    .replace(/chose to bowling/gi, 'chose to bowl')
    .replace(/elected to bowling/gi, 'elected to bowl')
    .replace(/chose to batting/gi, 'chose to bat')
    .replace(/elected to batting/gi, 'elected to bat')
    .trim();
}

async function fetchWithIncludeFallback(endpoint, token, extraParams = {}, fetchImpl = fetch) {
  const includeTiers = [
    'localteam,visitorteam,runs,venue,batting.batsman,bowling.bowler,lineup,balls',
    'localteam,visitorteam,runs,venue,batting.batsman,bowling.bowler,lineup',
    'localteam,visitorteam,runs,venue,batting,bowling,lineup',
    'localteam,visitorteam,runs,venue',
  ];

  for (const inc of includeTiers) {
    const url = new URL(`https://cricket.sportmonks.com/api/v2.0/${endpoint}`);
    url.searchParams.set('api_token', token);
    url.searchParams.set('include', inc);
    for (const [k, v] of Object.entries(extraParams)) url.searchParams.set(k, v);

    const res = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data)) return { data: json.data, error: null };
    }
    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return { data: [], error: `HTTP ${res.status}` };
    }
  }
  return { data: [], error: null };
}

function buildSportmonksInnings(item, teams, playersById, isCompleted) {
  const runsArr = Array.isArray(item.runs) ? [...item.runs].sort((a, b) => (a.inning || 1) - (b.inning || 1)) : [];
  const batRows = Array.isArray(item.batting) ? item.batting : [];
  const bowlRows = Array.isArray(item.bowling) ? item.bowling : [];

  const inningsList = runsArr.map((r, idx) => {
    const innNum = Number(r.inning || idx + 1);
    const score = Number(r.score ?? 0);
    const wickets = Number(r.wickets ?? 0);
    const oversVal = Number(r.overs ?? 0);
    const wholeOvers = Math.floor(oversVal);
    const remBalls = Math.round((oversVal - wholeOvers) * 10);
    const legalBalls = wholeOvers * 6 + remBalls;
    const scoreboardKey = `S${innNum}`;

    const innBatters = batRows
      .filter((b) => (b.scoreboard ? b.scoreboard === scoreboardKey : b.team_id === r.team_id))
      .map((b) => {
        const name = playerName(b.batsman, playersById, b.player_id) || `Batter #${b.player_id || '?'}`;
        const isOut = Boolean(b.wicket_id && Number(b.wicket_id) !== 84);
        return {
          name,
          runs: Number(b.score ?? 0),
          balls: Number(b.ball ?? 0),
          fours: Number(b.four_x ?? 0),
          sixes: Number(b.six_x ?? 0),
          out: isOut,
          active: !isCompleted && b.active === true,
          dismissal: isOut ? b.result?.name || 'out' : null,
        };
      });

    const innBowlers = bowlRows
      .filter((b) => (b.scoreboard ? b.scoreboard === scoreboardKey : b.team_id !== r.team_id))
      .map((b) => {
        const name = playerName(b.bowler, playersById, b.player_id) || `Bowler #${b.player_id || '?'}`;
        const ov = Number(b.overs ?? 0);
        const w = Math.floor(ov);
        const rem = Math.round((ov - w) * 10);
        return {
          name,
          legalBalls: w * 6 + rem,
          overs: `${w}.${rem}`,
          runs: Number(b.runs ?? 0),
          wickets: Number(b.wickets ?? 0),
          active: !isCompleted && b.active === true,
        };
      });

    return {
      innings: innNum,
      teamId: r.team_id,
      runs: score,
      wickets,
      legalBalls,
      overs: `${wholeOvers}.${remBalls}`,
      runRate: runRate(score, legalBalls),
      extras: 0,
      finished: idx < runsArr.length - 1 || isCompleted,
      fallOfWickets: [],
      batters: innBatters,
      bowlers: innBowlers,
    };
  });

  if (inningsList[0]?.teamId && teams[1]?.id === inningsList[0].teamId) {
    teams.reverse();
  }

  return inningsList;
}

function mapSportmonksBalls(matchId, smBalls, playersById) {
  if (!Array.isArray(smBalls) || smBalls.length === 0) return [];
  const running = { 1: { runs: 0, wkts: 0, legal: 0 }, 2: { runs: 0, wkts: 0, legal: 0 } };
  const mapped = [];
  let seq = 0;

  for (const b of smBalls) {
    const innNum = b.scoreboard === 'S2' ? 2 : 1;
    const st = running[innNum];
    const s = b.score || {};
    const isWide = /wide/i.test(String(s.name || ''));
    const isNb = Boolean(s.noball) || /no.?ball/i.test(String(s.name || ''));
    const isBye = Number(s.bye || 0) > 0;
    const isLegBye = Number(s.leg_bye || 0) > 0;
    const extraType = isWide ? 'wide' : isNb ? 'noball' : isLegBye ? 'legbye' : isBye ? 'bye' : null;
    const legal = !isWide && !isNb;
    const batRuns = isWide || isBye || isLegBye ? 0 : Number(s.runs ?? 0);
    const extraRuns = isWide ? Math.max(1, Number(s.runs ?? 1)) : isNb ? Math.max(1, Number(s.noball_runs ?? 1)) : isBye ? Number(s.bye) : isLegBye ? Number(s.leg_bye) : 0;
    const totalBallRuns = batRuns + extraRuns;
    const wicket = Boolean(s.is_wicket || s.out);

    st.runs += totalBallRuns;
    if (legal) st.legal += 1;
    if (wicket) st.wkts += 1;

    const ballFloat = Number(b.ball ?? 0);
    const whole = Math.floor(ballFloat);
    const frac = Math.round((ballFloat - whole) * 10);
    const overNum = whole + 1;
    const ballInOver = Math.max(1, frac || ((st.legal - 1) % 6) + 1);
    const batter = playerName(b.batsman, playersById, b.batsman_id);
    const bowler = playerName(b.bowler, playersById, b.bowler_id);

    seq += 1;
    mapped.push({
      matchId,
      seq,
      loop: 1,
      innings: innNum,
      over: overNum,
      ball: ballInOver,
      label: `${Math.max(0, overNum - 1)}.${ballInOver}`,
      legal,
      batRuns,
      extraRuns,
      extraType,
      runs: totalBallRuns,
      wicket,
      dismissal: wicket ? s.name || 'out' : null,
      batter,
      bowler,
      totalRuns: st.runs,
      totalWickets: st.wkts,
      totalLegalBalls: st.legal,
      inningsEnd: false,
      commentary: s.name || null,
      createdAt: b.updated_at || new Date().toISOString(),
    });
  }
  return mapped;
}

function computeRealWinProb(first, second, oversPerInnings, target, winnerTeamId, teams, isCompleted) {
  if (isCompleted) {
    if (winnerTeamId) return winnerTeamId === teams[0]?.id ? 100 : 0;
    if (second && target) {
      if (second.runs >= target) return 0;
      if (second.runs === target - 1) return 50;
      return 100;
    }
    return 50;
  }
  if (!first) return 50;
  if (!second) {
    const parRate = 8.5;
    const diff = (first.runRate - parRate) * 4 - first.wickets * 3.5;
    return Math.round(Math.min(85, Math.max(15, 50 + diff)));
  }
  const effectiveTarget = target || first.runs + 1;
  const ballsLeft = Math.max(1, oversPerInnings * 6 - second.legalBalls);
  const need = Math.max(0, effectiveTarget - second.runs);
  const rrr = (need * 6) / ballsLeft;
  const wicketsInHand = 10 - second.wickets;
  const advantageTeam2 = (9.5 - rrr) * 6 + (wicketsInHand - 5) * 4;
  const team2Pct = Math.min(95, Math.max(5, 50 + advantageTeam2));
  return Math.round(100 - team2Pct);
}

function formatTossAction(elected) {
  const e = String(elected || '').toLowerCase();
  if (e.includes('bowl') || e.includes('field')) return 'bowl';
  if (e.includes('bat')) return 'bat';
  return e || 'bowl';
}

function buildResultText(item, teams, first, second, target) {
  const cleaned = cleanNoteText(item.note);
  if (cleaned && /won|tie|no result|abandoned|draw/i.test(cleaned)) return cleaned;
  if (item.winner_team_id) {
    const winner = teams.find((t) => t.id === item.winner_team_id);
    if (winner && second && target && second.runs >= target && winner.id === teams[1]?.id) {
      return `${winner.name} won by ${10 - second.wickets} wickets${item.rpc_target ? ' (DLS)' : ''}`;
    }
    if (winner && first && second && winner.id === teams[0]?.id) {
      return `${winner.name} won by ${Math.max(1, (target ? target - 1 : first.runs) - second.runs)} runs${item.rpc_target ? ' (DLS)' : ''}`;
    }
    if (winner) return `${winner.name} won`;
  }
  if (second && target && second.runs >= target) {
    return `${teams[1]?.name} won by ${10 - second.wickets} wickets${item.rpc_target ? ' (DLS)' : ''}`;
  }
  return cleaned || 'Match complete';
}

export async function syncSportmonksMatches({ token, hub, fetchImpl = fetch }) {
  if (!token) return { synced: 0, configured: false };

  try {
    const liveRes = await fetchWithIncludeFallback('livescores', token, {}, fetchImpl);
    if (liveRes.error) {
      console.warn('[Sportmonks] Livescores warning:', liveRes.error);
      return { synced: 0, configured: true, error: liveRes.error };
    }

    const combined = new Map();
    for (const item of liveRes.data) {
      if (item?.id) combined.set(item.id, item);
    }

    if (combined.size < 3 && Date.now() - fixturesFetchedAt > FIXTURES_CACHE_MS) {
      const range = `${isoDate(-1)},${isoDate(1)}`;
      const fixRes = await fetchWithIncludeFallback('fixtures', token, { 'filter[starts_between]': range }, fetchImpl);
      if (!fixRes.error) {
        cachedFixtures = [...fixRes.data].sort(
          (a, b) => new Date(b.starting_at || 0).getTime() - new Date(a.starting_at || 0).getTime()
        );
        fixturesFetchedAt = Date.now();
      }
    }

    for (const item of cachedFixtures) {
      if (combined.size >= 5) break;
      if (item?.id && !combined.has(item.id)) combined.set(item.id, item);
    }

    let synced = 0;
    let liveCount = 0;

    for (const item of [...combined.values()].slice(0, 6)) {
      const matchId = `sm_${item.id}`;
      const localId = item.localteam_id ?? item.localteam?.id ?? 1;
      const visitorId = item.visitorteam_id ?? item.visitorteam?.id ?? 2;
      const localName = item.localteam?.name || `Team ${localId}`;
      const visitorName = item.visitorteam?.name || `Team ${visitorId}`;
      const localCode = item.localteam?.code || `T${localId}`;
      const visitorCode = item.visitorteam?.code || `T${visitorId}`;

      const teams = [
        { id: localId, name: localName, short: localCode, flag: resolveTeamFlag(item.localteam, localCode, localName), captain: null },
        { id: visitorId, name: visitorName, short: visitorCode, flag: resolveTeamFlag(item.visitorteam, visitorCode, visitorName), captain: null },
      ];

      const playersById = new Map();
      for (const p of Array.isArray(item.lineup) ? item.lineup : []) {
        const pid = p.id ?? p.player_id;
        const name = playerName(p, playersById, pid);
        if (pid && name) playersById.set(pid, name);
      }

      const rawStatus = String(item.status || '').toUpperCase();
      const oversPerInnings = Number(item.rpc_overs) || (item.type === 'ODI' ? 50 : 20);
      const cleanedNote = cleanNoteText(item.note);
      const targetMatch = cleanedNote.match(/target\s+(\d+)/i);
      const runsArr = Array.isArray(item.runs) ? [...item.runs].sort((a, b) => (a.inning || 1) - (b.inning || 1)) : [];
      const prelimTarget = targetMatch
        ? Number(targetMatch[1])
        : item.rpc_target
          ? Number(item.rpc_target)
          : runsArr.length >= 2
            ? Number(runsArr[0].score ?? 0) + 1
            : null;
      const secondRuns = runsArr.length >= 2 ? Number(runsArr[1].score ?? 0) : null;
      const secondWkts = runsArr.length >= 2 ? Number(runsArr[1].wickets ?? 0) : 0;

      const isCompleted =
        Boolean(item.winner_team_id) ||
        ['FINISHED', 'FT', 'ABAN.', 'CANCL.', 'POSTP.', 'AWARDED', 'NO RESULT'].includes(rawStatus) ||
        /won by|match tied|no result|abandoned/i.test(cleanedNote) ||
        (prelimTarget !== null && secondRuns !== null && secondRuns >= prelimTarget) ||
        (runsArr.length >= 2 && secondWkts >= 10);

      const innings = buildSportmonksInnings(item, teams, playersById, isCompleted);
      const [first, second] = innings;
      const latestInn = innings.at(-1) || null;
      const target = prelimTarget ?? (first?.finished ? first.runs + 1 : null);

      const isNotStarted = rawStatus === 'NS' && !latestInn && !isCompleted;
      const isActuallyLive = !isCompleted && !isNotStarted && (Boolean(item.live) || Boolean(latestInn));
      if (isActuallyLive) liveCount += 1;

      const chase =
        isActuallyLive && second && !second.finished && target && second.runs < target
          ? {
              need: Math.max(0, target - second.runs),
              ballsLeft: Math.max(0, oversPerInnings * 6 - second.legalBalls),
              requiredRate: runRate(
                Math.max(0, target - second.runs),
                Math.max(1, oversPerInnings * 6 - second.legalBalls)
              ),
            }
          : null;

      const tossWinner = item.toss_won_team_id ? teams.find((t) => t.id === item.toss_won_team_id)?.name || null : null;
      const tossText = tossWinner && item.elected ? `${tossWinner} won the toss and chose to ${formatTossAction(item.elected)}` : null;

      const resultText = isCompleted ? buildResultText(item, teams, first, second, target) : null;
      const displayStatus = isCompleted ? 'RESULT' : isNotStarted ? (tossText ? 'TOSS' : 'UPCOMING') : 'LIVE';
      const displayNote = resultText || cleanedNote || tossText || (isNotStarted ? 'Waiting for first ball' : item.status || '');

      const activeBatters = (latestInn?.batters || []).filter((b) => b.active || !b.out).slice(-2);
      const activeBowler = (latestInn?.bowlers || []).find((b) => b.active) || (latestInn?.bowlers || []).at(-1) || null;

      const mappedSmBalls = mapSportmonksBalls(matchId, item.balls, playersById);
      const latestSmBall = mappedSmBalls.at(-1) || null;
      const resolvedBatter = latestSmBall?.batter || activeBatters[0]?.name || null;
      const resolvedBowler = latestSmBall?.bowler || activeBowler?.name || null;

      const matchMeta = {
        id: matchId,
        title: `${teams[0].name} vs ${teams[1].name}${item.round ? ` — ${item.round}` : ''}`,
        format: (item.type || 'T20').toUpperCase(),
        venue: item.venue?.name || 'Cricket Ground',
        source: 'sportmonks',
        status: displayStatus,
        statusText: displayNote,
        teams: teams.map(({ name, short, flag, captain }) => ({ name, short, flag, captain })),
        oversPerInnings,
        liveSummary: latestInn
          ? {
              team: teams[(latestInn.innings - 1) % 2]?.short || 'LIVE',
              runs: latestInn.runs,
              wickets: latestInn.wickets,
              overs: latestInn.overs,
            }
          : null,
      };

      const lastStored = await Ball.findOne({ matchId }).sort({ seq: -1 }).lean();
      if (latestInn && lastStored) {
        const sameInn = lastStored.innings === latestInn.innings;
        const deltaRuns = sameInn ? latestInn.runs - lastStored.totalRuns : latestInn.runs;
        const deltaWkts = sameInn ? latestInn.wickets - lastStored.totalWickets : latestInn.wickets;
        const deltaLegal = sameInn ? latestInn.legalBalls - lastStored.totalLegalBalls : latestInn.legalBalls;
        const changed = deltaRuns > 0 || deltaWkts > 0 || deltaLegal > 0 || !sameInn;

        if (changed && deltaRuns >= 0 && deltaRuns <= 12) {
          const wholeOver = Math.floor(Math.max(0, latestInn.legalBalls - 1) / 6) + 1;
          const ballSlot = latestInn.legalBalls > 0 ? ((latestInn.legalBalls - 1) % 6) + 1 : 1;
          const isWkt = deltaWkts > 0;
          const saved = await Ball.create({
            matchId,
            seq: lastStored.seq + 1,
            loop: 1,
            innings: latestInn.innings,
            over: wholeOver,
            ball: ballSlot,
            legal: deltaLegal > 0,
            batRuns: deltaRuns,
            extraRuns: 0,
            extraType: null,
            runs: deltaRuns,
            wicket: isWkt,
            dismissal: isWkt ? 'out' : null,
            batter: resolvedBatter,
            bowler: resolvedBowler,
            totalRuns: latestInn.runs,
            totalWickets: latestInn.wickets,
            totalLegalBalls: latestInn.legalBalls,
            inningsEnd: isCompleted,
            commentary:
              latestSmBall?.commentary ||
              (resolvedBatter && resolvedBowler
                ? `${resolvedBowler} to ${resolvedBatter}: ${isWkt ? 'WICKET!' : deltaRuns === 0 ? 'dot ball' : `${deltaRuns} run(s)`}`
                : displayNote),
          });
          hub?.broadcast(matchId, { type: 'ball', ...ballToJson(saved) });
        }
      } else if (latestInn && !lastStored && latestInn.runs <= 7 && latestInn.legalBalls <= 1) {
        await Ball.create({
          matchId,
          seq: 1,
          loop: 1,
          innings: latestInn.innings,
          over: 1,
          ball: Math.max(1, latestInn.legalBalls),
          legal: latestInn.legalBalls > 0,
          batRuns: latestInn.runs,
          extraRuns: 0,
          extraType: null,
          runs: latestInn.runs,
          wicket: latestInn.wickets > 0,
          dismissal: latestInn.wickets > 0 ? 'out' : null,
          batter: resolvedBatter,
          bowler: resolvedBowler,
          totalRuns: latestInn.runs,
          totalWickets: latestInn.wickets,
          totalLegalBalls: latestInn.legalBalls,
          inningsEnd: isCompleted,
          commentary: displayNote,
        });
      }

      const storedBalls = (await Ball.find({ matchId }).sort({ seq: 1 }).limit(200).lean()).map(ballToJson);
      const effectiveBalls = mappedSmBalls.length >= storedBalls.length ? mappedSmBalls : storedBalls;

      liveCache.set(matchId, {
        match: matchMeta,
        snapshot: {
          match: matchMeta,
          lastSeq: storedBalls.at(-1)?.seq || 0,
          loop: 1,
          balls: effectiveBalls,
          summaries: [],
          current: latestInn?.innings || 1,
          target,
          chase,
          result: resultText,
          winProbTeam1: computeRealWinProb(first, second, oversPerInnings, target, item.winner_team_id, teams, isCompleted),
          currentStriker: isCompleted ? null : resolvedBatter,
          currentBowler: isCompleted ? null : resolvedBowler,
          innings,
        },
      });

      hub?.broadcast(matchId, { type: 'snapshot_update', matchId });
      synced += 1;
    }

    console.log(`[Sportmonks] Synced ${synced} match(es) (${liveCount} live)`);
    return { synced, configured: true };
  } catch (err) {
    console.warn('[Sportmonks] Sync warning:', err.message);
    return { synced: 0, configured: true, error: err.message };
  }
}

export function startSportmonksPolling({ token, pollMs, hub }) {
  if (!token) {
    console.log('[Sportmonks] SPORTMONKS_API_TOKEN not set — serving always-live demo match');
    return null;
  }
  syncSportmonksMatches({ token, hub });
  const timer = setInterval(() => syncSportmonksMatches({ token, hub }), pollMs);
  timer.unref();
  console.log(`[Sportmonks] Fast live polling active every ${pollMs / 1000}s`);
  return timer;
}

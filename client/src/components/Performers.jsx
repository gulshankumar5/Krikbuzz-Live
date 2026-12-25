import React from 'react';
import { Award, Flame } from 'lucide-react';
import { TeamBadge } from './MatchHero.jsx';

const bestBy = (rows, scoreFn) => rows.reduce((top, r) => (!top || scoreFn(r) > scoreFn(top) ? r : top), null);

export function Performers({ match, info }) {
  if (!match?.innings?.length) return null;
  const batters = match.innings.flatMap((inn) => (inn.batters || []).map((b) => ({ ...b, team: inn.innings - 1 })));
  const bowlers = match.innings.flatMap((inn) => (inn.bowlers || []).map((b) => ({ ...b, team: 2 - inn.innings })));

  const topBat = bestBy(batters, (b) => b.runs);
  const topBowl = bestBy(bowlers, (b) => b.wickets * 100 - b.runs);
  if (!topBat && !topBowl) return null;

  return (
    <section className="performers-grid" aria-label="Top performers">
      {topBat && topBat.runs > 0 && (
        <div className="perf-card">
          <TeamBadge team={info.teams[topBat.team]} index={topBat.team} small />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.68rem', color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              <Flame size={12} color="var(--six)" /> Top Scorer
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{topBat.name}</div>
            <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-2)' }}>
              <strong>{topBat.runs}</strong> ({topBat.balls}b • {topBat.fours}×4, {topBat.sixes}×6)
            </div>
          </div>
        </div>
      )}
      {topBowl && (
        <div className="perf-card">
          <TeamBadge team={info.teams[topBowl.team]} index={topBowl.team} small />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.68rem', color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              <Award size={12} color="var(--accent)" /> Best Bowler
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{topBowl.name}</div>
            <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-2)' }}>
              <strong>{topBowl.wickets}/{topBowl.runs}</strong> in {topBowl.overs} ov
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

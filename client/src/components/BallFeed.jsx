import React, { useState } from 'react';
import { BallMark } from './BallMark.jsx';
import { ballHeadline } from '../lib/format.js';

function groupByOver(balls) {
  const groups = [];
  for (const b of [...balls].reverse()) {
    const key = `${b.innings}-${b.over}`;
    let g = groups.at(-1);
    if (!g || g.key !== key) {
      g = { key, innings: b.innings, over: b.over, balls: [] };
      groups.push(g);
    }
    g.balls.push(b);
  }
  return groups;
}

export function BallFeed({ balls, teams }) {
  const [showAll, setShowAll] = useState(false);

  if (!balls.length) {
    return (
      <section className="card card-pad" style={{ color: 'var(--muted)', textAlign: 'center' }}>
        Waiting for deliveries...
      </section>
    );
  }

  const allGroups = groupByOver(balls);
  const visible = showAll ? allGroups : allGroups.slice(0, 2);

  return (
    <section className="card" aria-label="Ball by ball commentary" aria-live="polite">
      <div className="card-header">
        <h2 className="card-title display">Ball-by-Ball Commentary</h2>
        <span className="num" style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{balls.length} balls</span>
      </div>

      {visible.map((g) => {
        const latest = g.balls[0];
        const runs = g.balls.reduce((s, b) => s + (b.runs || 0), 0);
        const wkts = g.balls.filter((b) => b.wicket).length;
        const short = teams?.[g.innings - 1]?.short || `Inn ${g.innings}`;
        return (
          <div key={g.key}>
            <div className="over-group-hdr num">
              <strong>Over {g.over}</strong>
              <span>
                {runs} run{runs === 1 ? '' : 's'}{wkts > 0 ? `, ${wkts} wkt` : ''} • {short} {latest.totalRuns}/{latest.totalWickets}
              </span>
            </div>
            {g.balls.map((b) => (
              <article key={b.seq} className={`ball-row ${b.wicket ? 'is-wicket' : ''}`}>
                <span className="ball-over-lbl num">{b.label}</span>
                <BallMark ball={b} size="sm" />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="ball-matchup">{ballHeadline(b)}</div>
                  {b.commentary && <p className="ball-comm">{b.commentary}</p>}
                </div>
              </article>
            ))}
          </div>
        );
      })}

      {allGroups.length > 2 && (
        <button
          className="btn"
          style={{ width: '100%', borderRadius: 0, borderLeft: 0, borderRight: 0, borderBottom: 0, padding: '11px' }}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? 'Show Latest 2 Overs' : `Show ${allGroups.length - 2} Earlier Over(s)`}
        </button>
      )}
    </section>
  );
}

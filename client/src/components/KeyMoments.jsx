import React from 'react';
import { BallMark } from './BallMark.jsx';
import { ballKind } from '../lib/format.js';

export function KeyMoments({ balls }) {
  const moments = balls.filter((b) => ['wicket', 'four', 'six'].includes(ballKind(b))).slice(-8).reverse();
  if (!moments.length) return null;

  return (
    <section aria-label="Key moments">
      <h2 className="card-title display" style={{ marginBottom: 8 }}>Key Moments</h2>
      <div className="moments-scroll">
        {moments.map((b) => (
          <div key={b.seq} className="moment-card">
            <BallMark ball={b} size="sm" />
            <div style={{ minWidth: 0 }}>
              <div className="num" style={{ fontSize: '0.7rem', color: 'var(--muted)', fontWeight: 700 }}>Over {b.label}</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {b.wicket ? `${b.batter || 'Batter'} (${b.dismissal || 'out'})` : `${b.batter || 'Batter'} hits ${b.batRuns === 6 ? 'SIX' : 'FOUR'}`}
              </div>
              {b.bowler && <div style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>off {b.bowler}</div>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

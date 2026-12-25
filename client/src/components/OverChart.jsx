import React from 'react';
import { BarChart3 } from 'lucide-react';

function runsPerOver(balls, oversCount) {
  return Array.from({ length: oversCount }, (_, idx) => {
    const inOver = balls.filter((b) => b.over === idx + 1);
    return {
      runs: inOver.reduce((s, b) => s + (b.runs || 0), 0),
      wickets: inOver.filter((b) => b.wicket).length,
      started: inOver.length > 0,
    };
  });
}

export function OverChart({ match, info }) {
  const inningsBalls = (match?.inningsBalls || []).filter((arr) => arr.length >= 2);
  if (!inningsBalls.length) return null;

  const overs = Math.min(20, Math.max(info.oversPerInnings || 5, ...inningsBalls.flat().map((b) => b.over || 1)));
  const series = inningsBalls.map((b) => runsPerOver(b, overs));
  const maxRuns = Math.max(12, ...series.flat().map((o) => o.runs));

  return (
    <section className="card card-pad" aria-label="Runs per over chart">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h2 className="card-title display" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <BarChart3 size={17} color="var(--accent)" /> Runs Per Over
        </h2>
        <div style={{ display: 'flex', gap: 10, fontSize: '0.74rem', color: 'var(--text-2)' }}>
          {series.map((_, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: i === 0 ? 'var(--team-a)' : 'var(--team-b)' }} />
              {info.teams[i]?.short}
            </span>
          ))}
        </div>
      </div>

      <div className="over-bars num" style={{ gridTemplateColumns: `repeat(${overs}, minmax(0, 1fr))` }}>
        {Array.from({ length: overs }, (_, o) => (
          <div key={o} className="over-col">
            {series.map((s, i) => {
              const bar = s[o];
              if (!bar?.started) return null;
              const h = Math.max(4, Math.round((bar.runs / maxRuns) * 76));
              return (
                <div key={i} className="bar-wrap">
                  {bar.wickets > 0 && <span style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--wicket)', marginBottom: 2 }} />}
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-2)', marginBottom: 2 }}>{bar.runs}</span>
                  <div className={`bar-rect ${i === 0 ? 'a' : 'b'}`} style={{ height: h }} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="num" style={{ display: 'grid', gridTemplateColumns: `repeat(${overs}, minmax(0, 1fr))`, textAlign: 'center', fontSize: '0.7rem', color: 'var(--muted)', paddingTop: 4 }}>
        {Array.from({ length: overs }, (_, o) => <span key={o}>{o + 1}</span>)}
      </div>
    </section>
  );
}

import React from 'react';
import { TrendingUp } from 'lucide-react';

const W = 620;
const H = 200;
const PAD = { l: 34, r: 16, t: 16, b: 26 };

function buildSeries(balls) {
  const pts = [[0, 0]];
  const wickets = [];
  for (const b of balls) {
    pts.push([b.totalLegalBalls, b.totalRuns]);
    if (b.wicket) wickets.push([b.totalLegalBalls, b.totalRuns]);
  }
  return { pts, wickets };
}

export function WormChart({ match, info }) {
  const inningsBalls = (match?.inningsBalls || []).filter((arr) => arr.length >= 2);
  if (!inningsBalls.length) return null;

  const totalOvers = info.oversPerInnings || 5;
  const maxBalls = Math.max(totalOvers * 6, ...inningsBalls.flat().map((b) => b.totalLegalBalls || 0));
  const series = inningsBalls.map(buildSeries);
  const maxRuns = Math.max(20, match.target || 0, ...series.flatMap((s) => s.pts.map((p) => p[1])));
  const ceilRuns = Math.ceil(maxRuns / 10) * 10;

  const x = (n) => PAD.l + (n / maxBalls) * (W - PAD.l - PAD.r);
  const y = (r) => H - PAD.b - (r / ceilRuns) * (H - PAD.t - PAD.b);
  const pathOf = (pts) => pts.map(([n, r], i) => `${i ? 'L' : 'M'}${x(n).toFixed(1)} ${y(r).toFixed(1)}`).join(' ');
  const colors = ['var(--team-a)', 'var(--team-b)'];
  const yTicks = [0, Math.round(ceilRuns / 2), ceilRuns];

  return (
    <section className="card card-pad" aria-label="Run progress worm chart">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
        <h2 className="card-title display" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <TrendingUp size={17} color="var(--accent)" /> Run Progress (Worm)
        </h2>
        <div style={{ display: 'flex', gap: 12, fontSize: '0.75rem', color: 'var(--text-2)' }}>
          {series.map((_, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 14, height: 3, borderRadius: 2, background: colors[i] }} />
              {info.teams[i]?.short}
            </span>
          ))}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--wicket)' }} /> Wicket
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} className="num">
        {yTicks.map((r) => (
          <g key={r}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(r)} y2={y(r)} stroke="var(--border)" strokeWidth="1" />
            <text x={PAD.l - 6} y={y(r) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{r}</text>
          </g>
        ))}
        {match.target > 0 && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(match.target)} y2={y(match.target)} stroke="var(--accent)" strokeDasharray="5 5" strokeWidth="1.2" />
            <text x={W - PAD.r} y={y(match.target) - 5} textAnchor="end" fontSize="11" fill="var(--accent)">Target {match.target}</text>
          </g>
        )}
        {series.map((s, i) => (
          <g key={i}>
            <path d={pathOf(s.pts)} fill="none" stroke={colors[i]} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            {s.wickets.map(([n, r], k) => (
              <circle key={k} cx={x(n)} cy={y(r)} r="4.5" fill="var(--wicket)" stroke="var(--surface)" strokeWidth="1.5" />
            ))}
            <circle cx={x(s.pts.at(-1)[0])} cy={y(s.pts.at(-1)[1])} r="3.5" fill={colors[i]} />
          </g>
        ))}
      </svg>
    </section>
  );
}

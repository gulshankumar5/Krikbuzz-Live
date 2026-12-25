import React from 'react';
import { Sparkles } from 'lucide-react';

export function InningsSummaries({ summaries, teams }) {
  if (!summaries?.length) return null;
  return (
    <section className="stack" aria-label="Innings summaries">
      {summaries.map((s) => (
        <details key={`${s.loop}-${s.innings}`} className="card" open>
          <summary style={{ padding: '12px 14px', cursor: 'pointer', listStyle: 'none', borderLeft: '4px solid var(--accent)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
              <Sparkles size={13} /> {teams?.[s.innings - 1]?.name || `Innings ${s.innings}`} Summary
            </div>
            <div style={{ marginTop: 4, fontWeight: 600, fontSize: '0.88rem' }}>{s.headline}</div>
          </summary>
          <ul style={{ margin: 0, padding: '0 16px 12px 30px', fontSize: '0.82rem', color: 'var(--text-2)', lineHeight: 1.55 }}>
            {s.highlights.map((h, i) => <li key={i}>{h}</li>)}
          </ul>
        </details>
      ))}
    </section>
  );
}

import React, { useState } from 'react';
import { ShieldCheck, Zap } from 'lucide-react';
import { api } from '../lib/api.js';

const PRESETS = [
  { label: 'Random', body: {} },
  { label: 'Dot', body: { legal: true, batRuns: 0 } },
  { label: '4 Runs', body: { legal: true, batRuns: 4 } },
  { label: '6 Runs', body: { legal: true, batRuns: 6 } },
  { label: 'Wicket', body: { legal: true, batRuns: 0, wicket: true, dismissal: 'bowled' } },
  { label: 'Wide', body: { legal: false, batRuns: 0, extraRuns: 1, extraType: 'wide' } },
  { label: 'No-Ball', body: { legal: false, batRuns: 1, extraRuns: 1, extraType: 'noball' } },
];

export function AdminBar({ matchId }) {
  const [busy, setBusy] = useState(false);

  async function trigger(body) {
    setBusy(true);
    try {
      await api(`/matches/${matchId}/simulate`, { method: 'POST', body });
    } catch {
      // handled silently
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-bar" role="region" aria-label="Admin match controls">
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: 'var(--accent)', marginRight: 6 }}>
        <ShieldCheck size={16} /> Admin Controls:
      </span>
      {PRESETS.map((p) => (
        <button key={p.label} className="btn btn-sm" disabled={busy} onClick={() => trigger(p.body)}>
          <Zap size={12} /> {p.label}
        </button>
      ))}
    </div>
  );
}

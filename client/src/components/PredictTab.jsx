import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, Lock, Flame } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../hooks/useAuth.jsx';

const BUCKETS = ['0-5', '6-10', '11+'];

export function PredictTab({ matchId, balls, events, onRequireAuth }) {
  const { user } = useAuth();
  const [mine, setMine] = useState(null);
  const [board, setBoard] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const last = balls.at(-1);

  const loadMine = useCallback(() => {
    if (!user) { setMine(null); return; }
    api(`/matches/${matchId}/predictions/mine`).then(setMine).catch(() => {});
  }, [user, matchId]);

  const loadBoard = useCallback(() => {
    api(`/matches/${matchId}/leaderboard`).then((d) => setBoard(d.leaderboard || [])).catch(() => {});
  }, [matchId]);

  useEffect(() => { loadBoard(); }, [loadBoard]);
  useEffect(() => { loadMine(); }, [loadMine, last?.loop, last?.innings, last?.over]);

  const pushedBoard = [...events].reverse().find((e) => e.type === 'leaderboard');
  useEffect(() => {
    if (pushedBoard) {
      setBoard(pushedBoard.leaderboard || []);
      loadMine();
    }
  }, [pushedBoard, loadMine]);

  async function pick(bucket) {
    if (!user) { onRequireAuth(); return; }
    if (!mine?.next) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/matches/${matchId}/predictions`, {
        method: 'POST',
        body: { innings: mine.next.innings, over: mine.next.over, bucket },
      });
      setNotice({ type: 'ok', text: `Locked ${bucket} runs for Innings ${mine.next.innings}, Over ${mine.next.over}!` });
      await loadMine();
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
      loadMine();
    } finally {
      setBusy(false);
    }
  }

  const next = mine?.next;
  const already = next && mine?.predictions?.find((p) => p.loop === next.loop && p.innings === next.innings && p.over === next.over);
  const ballsLeft = last && next && next.innings === last.innings && !last.inningsEnd ? (6 - (last.totalLegalBalls % 6)) % 6 : null;

  return (
    <div className="stack" style={{ padding: 14 }}>
      <div>
        <h3 className="display" style={{ margin: '0 0 4px', fontSize: '1.3rem' }}>Predict Next Over</h3>
        {!user ? (
          <div>
            <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--muted)' }}>
              Call the runs bucket before the over starts. <strong>10 pts</strong> exact • <strong>3 pts</strong> adjacent.
            </p>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={onRequireAuth}>
              Sign In to Play Predictions
            </button>
          </div>
        ) : !next ? (
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--muted)' }}>
            Final over in progress — predictions reopen on the next match loop.
          </p>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--muted)' }}>
              Innings {next.innings}, Over {next.over} •{' '}
              {already ? (
                <strong style={{ color: 'var(--accent)' }}>Picked {already.bucket}</strong>
              ) : ballsLeft !== null ? (
                <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  {ballsLeft === 0 ? 'Next ball locks this over!' : `${ballsLeft} ball${ballsLeft === 1 ? '' : 's'} until lock`}
                </span>
              ) : (
                'Locks on first ball'
              )}
            </p>

            {notice && <div className={`alert ${notice.type}`} style={{ marginTop: 8 }}>{notice.text}</div>}

            <div className="bucket-grid num">
              {BUCKETS.map((b) => (
                <button
                  key={b}
                  className={`bucket-btn ${already?.bucket === b ? 'chosen' : ''}`}
                  disabled={busy || Boolean(already)}
                  onClick={() => pick(b)}
                >
                  {b}
                </button>
              ))}
            </div>
            <p style={{ margin: 0, fontSize: '0.73rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Lock size={12} /> 10 pts exact • 3 pts adjacent • 1 pick per over
            </p>
          </>
        )}
      </div>

      {/* Recent Picks */}
      {user && mine?.predictions?.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <h4 className="display" style={{ margin: '0 0 6px', fontSize: '1.1rem' }}>Your Recent Picks</h4>
          <div className="stack" style={{ gap: 6 }}>
            {mine.predictions.slice(0, 5).map((p) => (
              <div key={`${p.loop}-${p.innings}-${p.over}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 9px', borderRadius: 8, background: 'var(--surface-2)' }} className="num">
                <span>Inn {p.innings} Ov {p.over}: <strong>{p.bucket}</strong></span>
                <span style={{ color: p.status === 'scored' && p.points > 0 ? 'var(--accent)' : 'var(--muted)', fontWeight: 700 }}>
                  {p.status === 'scored' ? `${p.actualRuns} runs (+${p.points})` : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Leaderboard */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
        <h4 className="display" style={{ margin: '0 0 8px', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Trophy size={16} color="var(--six)" /> Live Leaderboard
        </h4>
        {board.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--muted)' }}>Points appear automatically once an over finishes.</p>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {board.map((r) => (
              <div
                key={r.userId}
                className="num"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 9,
                  background: r.userId === user?.id ? 'var(--accent-tint)' : 'var(--surface-2)',
                  fontSize: '0.83rem',
                }}
              >
                <span style={{ width: 20, fontWeight: 800, color: 'var(--muted)' }}>#{r.rank}</span>
                <span style={{ flex: 1, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.name}{r.userId === user?.id ? ' (you)' : ''}
                </span>
                {r.streak >= 2 && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: '0.7rem', fontWeight: 700, color: 'var(--six)' }}>
                    <Flame size={12} /> {r.streak}
                  </span>
                )}
                <strong style={{ color: 'var(--accent)', fontSize: '0.92rem' }}>{r.points} pts</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

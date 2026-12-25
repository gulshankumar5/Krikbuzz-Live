import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../hooks/useAuth.jsx';

export function ChatTab({ matchId, events, onRequireAuth }) {
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    setHistory([]);
    api(`/matches/${matchId}/chat`)
      .then((d) => setHistory(d.messages || []))
      .catch(() => setHistory([]));
  }, [matchId]);

  const messages = useMemo(() => {
    const seen = new Set(history.map((m) => m.id));
    const live = events.filter((e) => e.type === 'chat' && e.message && !seen.has(e.message.id)).map((e) => e.message);
    return [...history, ...live];
  }, [history, events]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  async function send(e) {
    e.preventDefault();
    if (!user) { onRequireAuth(); return; }
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await api(`/matches/${matchId}/chat`, { method: 'POST', body: { text } });
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="scroll-box" role="log" aria-live="polite" aria-label="Live fan chat">
        {messages.length === 0 ? (
          <p style={{ margin: 'auto', color: 'var(--muted)', fontSize: '0.84rem' }}>No messages yet. Start cheering!</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="chat-bubble">
              <strong style={{ color: m.role === 'admin' ? 'var(--six)' : m.userId === user?.id ? 'var(--accent)' : 'var(--text)' }}>
                {m.name}{m.role === 'admin' ? ' ★' : ''}:
              </strong>{' '}
              <span style={{ color: 'var(--text-2)', wordBreak: 'break-word' }}>{m.text}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
        {error && <div className="alert err" role="alert">{error}</div>}
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="input"
            maxLength={280}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Write a message (5/10s moderated)...' : 'Sign in to join fan chat...'}
            aria-label="Chat message"
          />
          <button className="btn btn-primary" type="submit" disabled={busy || (user && !text.trim())} aria-label="Send message">
            <Send size={15} />
          </button>
        </div>
      </form>
    </div>
  );
}

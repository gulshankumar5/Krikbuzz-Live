import React, { useEffect, useRef, useState } from 'react';
import { Mic, Volume2, VolumeX } from 'lucide-react';
import { api } from '../lib/api.js';

const SUGGESTIONS = [
  'Who is batting right now?',
  'Who is the top scorer?',
  'Who took the most wickets?',
  'What is the run rate?',
  'How many boundaries?',
  'What is the current partnership?',
];

export function AskTab({ matchId }) {
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakOut, setSpeakOut] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [thread]);

  async function ask(qText) {
    const q = (qText ?? question).trim();
    if (!q || busy) return;
    setBusy(true);
    setQuestion('');
    setThread((prev) => [...prev, { q, a: null }]);
    try {
      const { answer } = await api(`/matches/${matchId}/ask`, { method: 'POST', body: { question: q } });
      setThread((prev) => prev.map((item, i) => (i === prev.length - 1 ? { ...item, a: answer } : item)));
      if (speakOut && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(answer));
      }
    } catch (err) {
      setThread((prev) => prev.map((item, i) => (i === prev.length - 1 ? { ...item, a: err.message, err: true } : item)));
    } finally {
      setBusy(false);
    }
  }

  function startMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setThread((prev) => [...prev, { q: 'Voice input', a: 'Voice recognition is not supported in this browser.', err: true }]);
      return;
    }
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.onresult = (e) => {
      const words = e.results?.[0]?.[0]?.transcript;
      if (words) ask(words);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  }

  return (
    <div>
      <div className="scroll-box" role="log" aria-live="polite" aria-label="Ask the match answers">
        {thread.length === 0 ? (
          <div>
            <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--muted)' }}>
              Every number is computed directly from stored match deliveries — never guessed.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SUGGESTIONS.map((s) => (
                <button key={s} className="btn btn-sm" onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
          </div>
        ) : (
          thread.map((item, i) => (
            <React.Fragment key={i}>
              <div className="ask-q">{item.q}</div>
              <div className="ask-a" style={{ color: item.err ? 'var(--wicket)' : undefined }}>
                {item.a ?? 'Computing from match data...'}
              </div>
            </React.Fragment>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); ask(); }}
        style={{ padding: 12, borderTop: '1px solid var(--border)' }}
      >
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="input"
            maxLength={200}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask from stored match data..."
            aria-label="Ask the match question"
          />
          <button
            type="button"
            className={`btn btn-icon ${listening ? 'btn-primary' : ''}`}
            onClick={startMic}
            aria-label="Voice question"
            title="Speak your question"
          >
            <Mic size={16} />
          </button>
          <button
            type="button"
            className={`btn btn-icon ${speakOut ? 'btn-primary' : ''}`}
            onClick={() => setSpeakOut((v) => !v)}
            aria-label="Toggle read answers aloud"
            title={speakOut ? 'Voice read-aloud on' : 'Voice read-aloud off'}
          >
            {speakOut ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button className="btn btn-primary" type="submit" disabled={busy || !question.trim()}>Ask</button>
        </div>
      </form>
    </div>
  );
}

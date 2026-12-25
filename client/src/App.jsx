import React, { useEffect, useRef, useState } from 'react';
import {
  Bell, BellOff, HelpCircle, LogOut, MessageSquare, Moon, Radio, Sun, Target, User,
} from 'lucide-react';
import { useAuth } from './hooks/useAuth.jsx';
import { useMatch } from './hooks/useMatch.js';
import { BrandLogo } from './components/BrandLogo.jsx';
import { ConnectionBanner } from './components/ConnectionBanner.jsx';
import { MatchHero, MatchHeroSkeleton } from './components/MatchHero.jsx';
import { ScorecardTables } from './components/ScorecardTables.jsx';
import { Performers } from './components/Performers.jsx';
import { WormChart } from './components/WormChart.jsx';
import { OverChart } from './components/OverChart.jsx';
import { KeyMoments } from './components/KeyMoments.jsx';
import { BallFeed } from './components/BallFeed.jsx';
import { InningsSummaries } from './components/InningsSummaries.jsx';
import { PredictTab } from './components/PredictTab.jsx';
import { ChatTab } from './components/ChatTab.jsx';
import { AskTab } from './components/AskTab.jsx';
import { AdminBar } from './components/AdminBar.jsx';
import { AuthDialog } from './components/AuthDialog.jsx';

function statusBadgeColor(status) {
  if (status === 'LIVE') return 'var(--wicket)';
  if (status === 'DEMO') return '#38bdf8';
  if (status === 'TOSS' || status === 'UPCOMING') return 'var(--six)';
  return 'var(--muted)';
}

export default function App() {
  const { user, logout } = useAuth();
  const [activeMatchId, setActiveMatchId] = useState('demo');
  const [tab, setTab] = useState('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [wicketAlerts, setWicketAlerts] = useState(false);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  const userPickedRef = useRef(false);

  const { matches, info, match, balls, summaries, status, error, events, reload } = useMatch(activeMatchId, { wicketAlerts });

  // Smart default: if a real match is actively LIVE on initial open, focus it automatically once
  useEffect(() => {
    if (userPickedRef.current || !matches.length) return;
    const realLive = matches.find((m) => m.source === 'sportmonks' && m.status === 'LIVE');
    if (realLive && activeMatchId === 'demo') {
      userPickedRef.current = true;
      setActiveMatchId(realLive.id);
    }
  }, [matches, activeMatchId]);

  const selectMatch = (id) => {
    userPickedRef.current = true;
    setActiveMatchId(id);
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('kb_theme', next);
    setTheme(next);
  };

  const toggleAlerts = async () => {
    if (!('Notification' in window)) return;
    if (!wicketAlerts && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;
    }
    setWicketAlerts((v) => !v);
  };

  const panelTab = tab === 'live' ? 'predict' : tab;

  return (
    <div className="app-root">
      <a href="#main" className="sr-only skip-link">Skip to live match</a>
      <ConnectionBanner status={status} error={error} onRetry={reload} />

      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <BrandLogo size={38} />
            <div>
              <h1 className="brand-title display">KRIKBUZZ <span>LIVE</span></h1>
              <p className="brand-sub">Real-Time Match Centre</p>
            </div>
          </div>

          <div className="top-actions">
            <span className={`live-pill ${status === 'live' ? 'live' : 'reconnecting'}`} role="status">
              <span className="pulse-dot" />
              <span className="hide-xs">{status === 'live' ? 'LIVE WS' : status === 'loading' ? 'SYNCING' : 'CATCHING UP'}</span>
            </span>

            <button className="btn btn-sm" onClick={toggleAlerts} aria-pressed={wicketAlerts} title="Toggle wicket notifications">
              {wicketAlerts ? <Bell size={14} /> : <BellOff size={14} />}
              <span className="hide-xs">{wicketAlerts ? 'Alerts On' : 'Alerts'}</span>
            </button>

            <button className="btn btn-icon" onClick={toggleTheme} aria-label="Toggle theme" title="Switch light / dark mode">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {user ? (
              <button className="btn btn-sm" onClick={logout} title="Sign out">
                <User size={14} /> <span className="hide-xs">{user.name}</span> <LogOut size={13} />
              </button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setAuthOpen(true)}>Sign In</button>
            )}
          </div>
        </div>
      </header>

      <div className="shell">
        {matches.length > 0 && (
          <nav className="match-strip" aria-label="Matches">
            {matches.map((m) => (
              <button
                key={m.id}
                className={`match-pill ${m.id === activeMatchId ? 'active' : ''}`}
                onClick={() => selectMatch(m.id)}
              >
                <div className="match-pill-meta">
                  <span>{m.format} • {m.source === 'sportmonks' ? 'REAL MATCH' : 'DEMO SIM'}</span>
                  <span style={{ color: statusBadgeColor(m.status) }}>
                    {m.status === 'LIVE' ? '● LIVE' : m.status}
                  </span>
                </div>
                <div className="match-pill-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {m.teams?.[0]?.flag && <img src={m.teams[0].flag} alt="" className="mini-flag" />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.title}</span>
                </div>
                <div className="match-pill-score num" style={{ color: m.status === 'RESULT' ? 'var(--text-2)' : 'var(--accent)' }}>
                  {m.status === 'RESULT' && m.statusText
                    ? m.statusText
                    : m.liveSummary
                      ? `${m.liveSummary.team} ${m.liveSummary.runs}/${m.liveSummary.wickets} (${m.liveSummary.overs})`
                      : m.statusText || 'Tap to open match'}
                </div>
              </button>
            ))}
          </nav>
        )}

        {user?.role === 'admin' && activeMatchId === 'demo' && <AdminBar matchId={activeMatchId} />}

        <div className={tab === 'live' ? '' : 'hide-mobile'}>
          {!match || !info ? <MatchHeroSkeleton /> : <MatchHero info={info} match={match} />}
        </div>

        <div className="layout-grid">
          <main id="main" className={`match-columns ${tab === 'live' ? '' : 'hide-mobile-grid'}`}>
            <div className="stack">
              {match && info && <ScorecardTables match={match} info={info} />}
              {match && info && <Performers match={match} info={info} />}
              {match && info && <OverChart match={match} info={info} />}
              <InningsSummaries summaries={summaries} teams={info?.teams} />
            </div>

            <div className="stack">
              {match && info && <WormChart match={match} info={info} />}
              <KeyMoments balls={balls} />
              <BallFeed balls={balls} teams={info?.teams} />
            </div>
          </main>

          <aside className={`fan-zone ${tab === 'live' ? 'hide-mobile' : ''}`} aria-label="Fan zone">
            <div className="card">
              <div className="panel-tabs" role="tablist">
                <button role="tab" aria-selected={panelTab === 'predict'} className={`panel-tab ${panelTab === 'predict' ? 'active' : ''}`} onClick={() => setTab('predict')}>
                  <Target size={15} /> Predict
                </button>
                <button role="tab" aria-selected={panelTab === 'chat'} className={`panel-tab ${panelTab === 'chat' ? 'active' : ''}`} onClick={() => setTab('chat')}>
                  <MessageSquare size={15} /> Chat
                </button>
                <button role="tab" aria-selected={panelTab === 'ask'} className={`panel-tab ${panelTab === 'ask' ? 'active' : ''}`} onClick={() => setTab('ask')}>
                  <HelpCircle size={15} /> Ask
                </button>
              </div>

              {panelTab === 'predict' && (
                <PredictTab matchId={activeMatchId} balls={balls} events={events} onRequireAuth={() => setAuthOpen(true)} />
              )}
              {panelTab === 'chat' && (
                <ChatTab matchId={activeMatchId} events={events} onRequireAuth={() => setAuthOpen(true)} />
              )}
              {panelTab === 'ask' && <AskTab matchId={activeMatchId} />}
            </div>
          </aside>
        </div>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <button className={tab === 'live' ? 'active' : ''} onClick={() => setTab('live')}>
          <Radio size={18} /> Live
        </button>
        <button className={tab === 'predict' ? 'active' : ''} onClick={() => setTab('predict')}>
          <Target size={18} /> Predict
        </button>
        <button className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>
          <MessageSquare size={18} /> Chat
        </button>
        <button className={tab === 'ask' ? 'active' : ''} onClick={() => setTab('ask')}>
          <HelpCircle size={18} /> Ask
        </button>
      </nav>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}

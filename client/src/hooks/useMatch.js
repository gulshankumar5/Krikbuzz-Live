import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, wsBaseUrl } from '../lib/api.js';
import { deriveMatch } from '@shared/score.js';

const reconnectDelay = (code, attempt) =>
  code === 1012 ? 250 + Math.floor(Math.random() * 750) : Math.min(1000 * 2 ** attempt, 8000);

export function useMatch(matchId = 'demo', { wicketAlerts = false } = {}) {
  const [matches, setMatches] = useState([]);
  const [snapshot, setSnapshot] = useState(null);
  const [balls, setBalls] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [commentaryMap, setCommentaryMap] = useState({});
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const wicketAlertsRef = useRef(wicketAlerts);
  wicketAlertsRef.current = wicketAlerts;

  const loadMatches = useCallback(async () => {
    try {
      const data = await api('/matches');
      setMatches(data.matches || []);
    } catch {
      // keep existing match strip on transient network hiccup
    }
  }, []);

  useEffect(() => {
    loadMatches();
    const id = setInterval(loadMatches, 10_000);
    return () => clearInterval(id);
  }, [loadMatches]);

  useEffect(() => {
    let cancelled = false;
    let ws = null;
    let retryTimer = null;
    let attempt = 0;
    let lastSeq = 0;

    setStatus('loading');
    setError('');
    setSnapshot(null);
    setBalls([]);
    setSummaries([]);
    setCommentaryMap({});
    setEvents([]);

    const loadSnapshot = async () => {
      const snap = await api(`/matches/${matchId}/scorecard`);
      if (cancelled) return null;
      lastSeq = snap.lastSeq || 0;
      setSnapshot(snap);
      setBalls(snap.balls || []);
      setSummaries(snap.summaries || []);
      return snap;
    };

    const addBall = (ball) => {
      if (cancelled) return;
      if (ball.matchId && ball.matchId !== matchId) return;
      if (ball.seq <= lastSeq) return;
      lastSeq = ball.seq;
      const { type, ...clean } = ball;
      setBalls((prev) => (prev.length && prev[prev.length - 1].loop !== clean.loop ? [clean] : [...prev, clean]));
      if (clean.wicket && wicketAlertsRef.current && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(`WICKET! ${clean.totalRuns}/${clean.totalWickets}`, {
          body: `${clean.batter || 'Batter'} (${clean.dismissal || 'out'}) off ${clean.bowler || 'Bowler'}`,
        });
      }
    };

    const connect = () => {
      if (cancelled) return;
      const socket = new WebSocket(`${wsBaseUrl()}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}`);
      ws = socket;

      socket.onmessage = (evt) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'ball') addBall(msg);
          else if (msg.type === 'commentary') setCommentaryMap((prev) => ({ ...prev, [msg.seq]: msg.text }));
          else if (msg.type === 'synced') {
            attempt = 0;
            setStatus('live');
          } else if (msg.type === 'summary' && msg.summary) {
            setSummaries((prev) => [
              ...prev.filter((s) => !(s.loop === msg.summary.loop && s.innings === msg.summary.innings)),
              msg.summary,
            ]);
          } else if (msg.type === 'snapshot_update') {
            if (!msg.matchId || msg.matchId === matchId) loadSnapshot().catch(() => {});
          } else {
            setEvents((prev) => [...prev.slice(-99), msg]);
          }
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = (evt) => {
        if (cancelled) return;
        setStatus('reconnecting');
        retryTimer = setTimeout(connect, reconnectDelay(evt.code, attempt++));
      };
    };

    loadSnapshot()
      .then((snap) => { if (snap && !cancelled) connect(); })
      .catch((e) => {
        if (cancelled) return;
        setError(e.message || 'Could not load match');
        setStatus('error');
      });

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      if (ws) {
        ws.onmessage = null;
        ws.onclose = null;
        ws.close();
      }
    };
  }, [matchId, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const ballsWithCommentary = useMemo(
    () => balls.map((b) => (commentaryMap[b.seq] ? { ...b, commentary: commentaryMap[b.seq] } : b)),
    [balls, commentaryMap]
  );

  const match = useMemo(() => {
    if (!snapshot) return null;
    if (snapshot.match?.source === 'sportmonks') {
      const innings = Array.isArray(snapshot.innings) ? snapshot.innings : [];
      const inningsBalls = innings.map((inn) => ballsWithCommentary.filter((b) => b.innings === inn.innings));
      return {
        current: snapshot.current,
        target: snapshot.target,
        chase: snapshot.chase,
        result: snapshot.result,
        winProbTeam1: snapshot.winProbTeam1 ?? 50,
        currentStriker: snapshot.currentStriker,
        currentBowler: snapshot.currentBowler,
        innings,
        inningsBalls,
      };
    }
    return deriveMatch(ballsWithCommentary, snapshot.match.teams, snapshot.match.oversPerInnings);
  }, [snapshot, ballsWithCommentary]);

  const currentLoop = ballsWithCommentary.at(-1)?.loop;
  const loopSummaries = useMemo(
    () => summaries.filter((s) => !currentLoop || s.loop === currentLoop).sort((a, b) => a.innings - b.innings),
    [summaries, currentLoop]
  );

  return {
    matches,
    info: snapshot?.match || null,
    match,
    balls: ballsWithCommentary,
    summaries: loopSummaries,
    status,
    error,
    events,
    reload,
  };
}

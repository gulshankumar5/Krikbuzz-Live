import { WebSocketServer } from 'ws';
import { ballStream as dbBallStream, isKnownMatch } from './matchService.js';
import { createMemoryBus } from './bus.js';

const MAX_BACKLOG_BYTES = 1_000_000;
const REPLAY_ACK_EVERY = 200;
const MAX_LIVE_BUFFER = 2000;
const PING_MS = 25_000;

export function createHub({ streamBalls = dbBallStream, bus = createMemoryBus() } = {}) {
  const rooms = new Map();
  const wss = new WebSocketServer({ noServer: true });
  let draining = false;

  const roomOf = (matchId) => rooms.get(matchId) || rooms.set(matchId, new Set()).get(matchId);

  function deliver(c, text) {
    if (c.ws.readyState !== 1) return;
    if (c.ws.bufferedAmount > MAX_BACKLOG_BYTES) return c.ws.terminate();
    c.ws.send(text);
  }

  function sendBall(c, ball) {
    if (ball.seq <= c.lastSent) return;
    c.lastSent = ball.seq;
    deliver(c, JSON.stringify(ball));
  }

  function deliverLocal({ matchId, message }) {
    const text = JSON.stringify(message);
    for (const c of rooms.get(matchId) || []) {
      if (message.type !== 'ball') {
        deliver(c, text);
      } else if (c.replaying) {
        if (c.buffer.length < MAX_LIVE_BUFFER) c.buffer.push(message);
        else c.overflow = true;
      } else if (message.seq <= c.lastSent) {
        continue;
      } else if (c.lastSent && message.seq > c.lastSent + 1) {
        c.replaying = true;
        c.buffer = [message];
        runReplay(c);
      } else {
        c.lastSent = message.seq;
        deliver(c, text);
      }
    }
  }

  bus.subscribe(deliverLocal);
  const broadcast = (matchId, message) => bus.publish({ matchId, message });

  const flushed = (ws, text) => new Promise((resolve, reject) => ws.send(text, (err) => (err ? reject(err) : resolve())));

  async function streamStored(c) {
    let sent = 0;
    for await (const ball of streamBalls(c.matchId, c.lastSent)) {
      if (c.ws.readyState !== 1) return;
      if (ball.seq <= c.lastSent) continue;
      c.lastSent = ball.seq;
      const text = JSON.stringify({ type: 'ball', ...ball });
      if (++sent % REPLAY_ACK_EVERY === 0) await flushed(c.ws, text);
      else c.ws.send(text);
    }
  }

  async function replay(c) {
    for (;;) {
      await streamStored(c);
      if (c.ws.readyState !== 1) return;
      const held = c.buffer.sort((a, b) => a.seq - b.seq).filter((m) => m.seq > c.lastSent);
      const complete = !c.overflow && held.every((m, i) => m.seq === c.lastSent + 1 + i);
      c.buffer = [];
      c.overflow = false;
      if (complete) {
        for (const m of held) sendBall(c, m);
        c.replaying = false;
        break;
      }
    }
    deliver(c, JSON.stringify({ type: 'synced', lastSeq: c.lastSent }));
  }

  async function runReplay(c) {
    try {
      await replay(c);
    } catch (err) {
      console.error('[Hub] replay error:', err.message);
      c.ws.close(1011, 'Replay failed');
    }
  }

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const matchId = url.searchParams.get('matchId') || 'demo';
    if (!isKnownMatch(matchId)) return ws.close(4404, 'Unknown match');

    const sinceParam = url.searchParams.get('since');
    const since = sinceParam === null ? null : Number(sinceParam);
    if (since !== null && (!Number.isInteger(since) || since < 0)) return ws.close(4400, 'Invalid since');

    const c = { ws, matchId, buffer: [], overflow: false, replaying: since !== null, lastSent: since ?? 0, alive: true };
    ws.on('pong', () => { c.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => roomOf(matchId).delete(c));
    roomOf(matchId).add(c);

    if (since === null) {
      deliver(c, JSON.stringify({ type: 'synced', lastSeq: null }));
      return;
    }
    await runReplay(c);
  });

  const pinger = setInterval(() => {
    for (const room of rooms.values()) {
      for (const c of room) {
        if (!c.alive) { c.ws.terminate(); continue; }
        c.alive = false;
        c.ws.ping();
      }
    }
  }, PING_MS);
  pinger.unref();

  return {
    broadcast,
    clientCount: (matchId) => rooms.get(matchId)?.size ?? 0,
    attach(server) {
      server.on('upgrade', (req, socket, head) => {
        if (draining || new URL(req.url, 'http://localhost').pathname !== '/ws') return socket.destroy();
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
      });
    },
    drain() {
      draining = true;
      for (const room of rooms.values()) for (const c of room) c.ws.close(1012, 'Server restarting');
    },
    close() {
      clearInterval(pinger);
      for (const room of rooms.values()) for (const c of room) c.ws.terminate();
      wss.close();
    },
  };
}

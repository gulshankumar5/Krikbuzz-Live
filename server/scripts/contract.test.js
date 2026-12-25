import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');
const WS_BASE = BASE.replace(/^http/, 'ws');

async function req(method, path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

test('Required API & WebSocket contract verification', async () => {
  const h = await req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.deepEqual(h.body, { status: 'ok' });

  const email = `fan_${Date.now()}@test.com`;
  const su = await req('POST', '/api/auth/signup', { email, password: 'password123', name: 'Contract Fan' });
  assert.equal(su.status, 201);
  assert.equal(su.body.user.role, 'fan');
  const fanToken = su.body.token;

  assert.equal((await req('POST', '/api/auth/login', { email, password: 'password123' })).status, 200);
  assert.equal((await req('POST', '/api/matches/demo/simulate', {}, fanToken)).status, 403);

  const admin = await req('POST', '/api/auth/login', {
    email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live',
    password: process.env.ADMIN_PASSWORD || 'Admin@123',
  });
  assert.equal(admin.status, 200);
  assert.equal((await req('POST', '/api/matches/demo/simulate', {}, admin.body.token)).status, 201);

  const m = await req('GET', '/api/matches');
  assert.ok(m.body.matches.some((x) => x.id === 'demo'));

  const ballsRes = await req('GET', '/api/matches/demo/balls?since=0');
  assert.equal(ballsRes.status, 200);
  assert.ok(ballsRes.body.balls.length > 0);
  const since = Math.max(0, ballsRes.body.balls.at(-1).seq - 2);

  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${since}`);
    let last = since;
    let count = 0;
    const timer = setTimeout(() => { ws.close(); reject(new Error('WS timeout')); }, 8000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') {
        assert.equal(msg.seq, last + 1);
        last = msg.seq;
        count += 1;
        if (count >= 3) { clearTimeout(timer); ws.close(); resolve(); }
      }
    });
    ws.on('error', reject);
  });

  const mine = await req('GET', '/api/matches/demo/predictions/mine', undefined, fanToken);
  if (mine.body.next) {
    const p = await req('POST', '/api/matches/demo/predictions', {
      innings: mine.body.next.innings, over: mine.body.next.over, bucket: '6-10',
    }, fanToken);
    assert.ok([201, 409].includes(p.status));
  }
  assert.equal((await req('GET', '/api/matches/demo/leaderboard')).status, 200);
  assert.equal((await req('POST', '/api/matches/demo/chat', { text: 'madharchod' }, fanToken)).status, 422);
  assert.equal((await req('POST', '/api/matches/demo/chat', { text: 'What a cracking drive!' }, fanToken)).status, 201);

  const ask = await req('POST', '/api/matches/demo/ask', { question: 'Who is the top scorer?' });
  assert.equal(ask.status, 200);
  assert.ok(typeof ask.body.answer === 'string');

  const refuse = await req('POST', '/api/matches/demo/ask', { question: 'What is the weather tomorrow?' });
  assert.equal(refuse.status, 200);
  assert.doesNotMatch(refuse.body.answer, /\d/);
});

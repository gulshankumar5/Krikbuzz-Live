import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import WebSocket from 'ws';

import { createApp } from '../src/app.js';
import { seedAdmin } from '../src/seedAdmin.js';
import { createHub } from '../src/services/hub.js';
import { createSimulator, mulberry32 } from '../src/services/simulator.js';
import { wireBallEvents } from '../src/services/wiring.js';
import { blockedByWords } from '../src/services/moderation.js';
import { isGrounded } from '../src/services/commentary.js';
import { computeInnings, predictionPoints } from '../src/services/score.js';

let mem, server, hub, simulator, wiring, base, port;
let fanToken, adminToken;

const call = async (method, path, body, token) => {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
};

before(async () => {
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri());
  await seedAdmin({ adminEmail: 'admin@krikbuzz.live', adminPassword: 'Admin@123' });

  simulator = createSimulator({ rng: mulberry32(42), oversPerInnings: 5 });
  await simulator.init();
  hub = createHub();
  wiring = wireBallEvents({ simulator, hub, llm: null, push: null });

  server = http.createServer(createApp({ simulator, hub, llm: null, authLimit: { max: 1000, windowMs: 60_000 } }));
  hub.attach(server);
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
  base = `http://127.0.0.1:${port}`;
});

after(async () => {
  hub.close();
  server.close();
  await mongoose.disconnect();
  await mem.stop();
});

test('1. Health & Auth RBAC (signup always fan, admin seeded, simulate 403 fan / 201 admin)', async () => {
  assert.deepEqual((await call('GET', '/api/health')).body, { status: 'ok' });

  const s = await call('POST', '/api/auth/signup', { email: 'fan@test.com', password: 'password123', name: 'Aarav', role: 'admin' });
  assert.equal(s.status, 201);
  assert.equal(s.body.user.role, 'fan');
  fanToken = s.body.token;

  const a = await call('POST', '/api/auth/login', { email: 'admin@krikbuzz.live', password: 'Admin@123' });
  assert.equal(a.status, 200);
  assert.equal(a.body.user.role, 'admin');
  adminToken = a.body.token;

  assert.equal((await call('POST', '/api/matches/demo/simulate', {}, fanToken)).status, 403);
  const sim = await call('POST', '/api/matches/demo/simulate', { batRuns: 4, legal: true }, adminToken);
  assert.equal(sim.status, 201);
  assert.equal(sim.body.ball.seq, 1);
  assert.equal(sim.body.ball.runs, 4);
});

test('2. Scoreboard math: wides & no-balls do not advance legal balls', () => {
  const inn = computeInnings([
    { seq: 1, legal: true, batRuns: 4, extraRuns: 0, extraType: null, runs: 4, wicket: false, batter: 'Y. Jaiswal', bowler: 'M. Starc', over: 1, ball: 1 },
    { seq: 2, legal: false, batRuns: 0, extraRuns: 1, extraType: 'wide', runs: 1, wicket: false, batter: 'Y. Jaiswal', bowler: 'M. Starc', over: 1, ball: 2 },
    { seq: 3, legal: false, batRuns: 6, extraRuns: 1, extraType: 'noball', runs: 7, wicket: false, batter: 'Y. Jaiswal', bowler: 'M. Starc', over: 1, ball: 2 },
  ]);
  assert.equal(inn.legalBalls, 1);
  assert.equal(inn.overs, '0.1');
  assert.equal(inn.runs, 12);
  assert.equal(inn.batters[0].name, 'Y. Jaiswal');
  assert.equal(inn.bowlers[0].name, 'M. Starc');
});

test('3. WebSocket reconnect catch-up delivers missed balls in strict seq order before live ones', async () => {
  await simulator.bowl();
  await simulator.bowl();

  const seqs = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=1`);
    const got = [];
    const timer = setTimeout(() => { ws.close(); reject(new Error('WS timeout')); }, 3000);
    ws.on('message', async (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') got.push(msg.seq);
      if (msg.type === 'synced') await simulator.bowl();
      if (got.length === 3) { clearTimeout(timer); ws.close(); resolve(got); }
    });
  });

  assert.deepEqual(seqs, [2, 3, 4]);
});

test('4. Predictions: lock started over, unique per fan, auto-score 10/3/0 with leaderboard', async () => {
  assert.equal(predictionPoints('6-10', 8), 10);
  assert.equal(predictionPoints('0-5', 8), 3);
  assert.equal(predictionPoints('0-5', 14), 0);

  assert.equal((await call('POST', '/api/matches/demo/predictions', { innings: 1, over: 1, bucket: '6-10' }, fanToken)).status, 409);
  assert.equal((await call('POST', '/api/matches/demo/predictions', { innings: 1, over: 2, bucket: '6-10' }, fanToken)).status, 201);
  assert.equal((await call('POST', '/api/matches/demo/predictions', { innings: 1, over: 2, bucket: '0-5' }, fanToken)).status, 409);

  let b;
  do { b = await simulator.bowl(); } while (b.over < 3 && !b.inningsEnd);
  await wiring.idle();

  const lb = await call('GET', '/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  assert.ok(lb.body.leaderboard.length >= 1);
});

test('5. Fan chat: blocks English, Hindi, Hinglish, Devanagari abuse (422) & rate limits 5/10s (429)', async () => {
  for (const bad of ['fuck off', 'madharchod', 'teri maa ki chuut', 'ch00t', 'मादरचोद']) {
    assert.equal(blockedByWords(bad), true, bad);
  }
  for (const ok of ['sahi bola bhai', 'chot lag gayi', 'do or die match!']) {
    assert.equal(blockedByWords(ok), false, ok);
  }

  assert.equal((await call('POST', '/api/matches/demo/chat', { text: 'madharchod' }, fanToken)).status, 422);
  assert.equal((await call('POST', '/api/matches/demo/chat', { text: 'मादरचोद' }, fanToken)).status, 422);

  const codes = [];
  for (let i = 0; i < 6; i++) {
    codes.push((await call('POST', '/api/matches/demo/chat', { text: `Go India ${i}` }, fanToken)).status);
  }
  assert.ok(codes.includes(429), `Expected 429 in ${codes}`);
});

test('6. AI grounding: rejects invented stats & refuses out-of-scope questions', async () => {
  const sampleBall = { runs: 4, batRuns: 4, extraRuns: 0, totalRuns: 24, totalWickets: 1, ball: 3, over: 1, legal: true, totalLegalBalls: 3, wicket: false };
  assert.equal(isGrounded('Cracked through cover for four, score moves to 24/1.', sampleBall), true);
  assert.equal(isGrounded('That brings up his fifty!', sampleBall), false);

  const top = await call('POST', '/api/matches/demo/ask', { question: 'Who is the top scorer?' });
  assert.equal(top.status, 200);
  assert.match(top.body.answer, /\d/);

  const refuse = await call('POST', '/api/matches/demo/ask', { question: 'Who will win the 2030 World Cup?' });
  assert.equal(refuse.status, 200);
  assert.doesNotMatch(refuse.body.answer, /\d/);
});

test('7. G2 Innings summary generated with 3 highlights when innings ends', async () => {
  let b;
  do { b = await simulator.bowl(); } while (!b.inningsEnd);
  await wiring.idle();

  const snap = await call('GET', '/api/matches/demo/scorecard');
  assert.equal(snap.body.summaries.length, 1);
  assert.equal(snap.body.summaries[0].highlights.length, 3);
});

import WebSocket from 'ws';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');
const WS_BASE = BASE.replace(/^http/, 'ws');
const CLIENTS = Number(process.argv[2]) || 50;
const SECONDS = Number(process.argv[3]) || 25;

const snap = await (await fetch(`${BASE}/api/matches/demo/scorecard`)).json();
const startSeq = snap.lastSeq;
console.log(`Load test: ${CLIENTS} clients for ${SECONDS}s against ${BASE} (after seq ${startSeq})`);

const clients = [];
function connect(c) {
  c.ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${c.lastSeq}`);
  c.ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.type !== 'ball') return;
    if (c.got.has(m.seq)) c.dupes += 1;
    c.got.set(m.seq, Date.now() - new Date(m.createdAt).getTime());
    if (m.seq > c.lastSeq) c.lastSeq = m.seq;
  });
}

for (let i = 0; i < CLIENTS; i++) {
  const c = { id: i, lastSeq: startSeq, got: new Map(), dupes: 0, drops: i % 5 === 0 };
  clients.push(c);
  connect(c);
}

setTimeout(() => clients.filter((c) => c.drops).forEach((c) => c.ws.terminate()), (SECONDS * 1000) / 3);
setTimeout(() => clients.filter((c) => c.drops).forEach((c) => connect(c)), (SECONDS * 1600) / 3);

await new Promise((r) => setTimeout(r, SECONDS * 1000));
clients.forEach((c) => c.ws.close());

const maxSeq = Math.max(...clients.map((c) => c.lastSeq));
const expected = Array.from({ length: maxSeq - startSeq }, (_, i) => startSeq + 1 + i);

let missing = 0;
let dupes = 0;
let over1s = 0;
const latencies = [];

for (const c of clients) {
  dupes += c.dupes;
  for (const seq of expected) {
    if (!c.got.has(seq)) missing += 1;
    else if (!c.drops) {
      const lat = c.got.get(seq);
      latencies.push(lat);
      if (lat > 1000) over1s += 1;
    }
  }
}

latencies.sort((a, b) => a - b);
const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
const worst = latencies.at(-1) ?? 0;

console.log(`Balls: ${expected.length} | Missing: ${missing} | Duplicates: ${dupes}`);
console.log(`Latency: p50=${p50}ms p95=${p95}ms max=${worst}ms | Over 1000ms: ${over1s}`);
const pass = expected.length >= 3 && missing === 0 && dupes === 0 && over1s === 0;
console.log(pass ? 'PASS' : 'FAIL');
process.exit(pass ? 0 : 1);

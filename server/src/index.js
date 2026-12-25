import http from 'node:http';
import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { seedAdmin } from './seedAdmin.js';
import { createApp } from './app.js';
import { createBus } from './services/bus.js';
import { createHub } from './services/hub.js';
import { createSimulator } from './services/simulator.js';
import { createLlm, withBudget } from './services/llm.js';
import { createPush } from './services/push.js';
import { wireBallEvents } from './services/wiring.js';
import { scorePending } from './services/predictions.js';
import { runMatchClock } from './services/clock.js';
import { startSportmonksPolling } from './services/sportmonksSync.js';

await connectDb(config.mongoUri);
await seedAdmin(config);

const simulator = createSimulator({
  intervalMs: config.ballIntervalMs,
  oversPerInnings: config.oversPerInnings,
});
await simulator.init();

const llm = withBudget(
  createLlm({ apiUrl: config.llmApiUrl, apiKey: config.llmApiKey, model: config.llmModel }),
  { perDay: config.llmDailyBudget, perMinute: config.llmPerMinute }
);

const bus = await createBus(config.redisUrl);
const hub = createHub({ bus });
const push = createPush({
  publicKey: config.vapidPublicKey,
  privateKey: config.vapidPrivateKey,
  subject: config.vapidSubject,
});

wireBallEvents({ simulator, hub, llm, push });
await scorePending('demo');

const clock = config.runSimulator ? runMatchClock({ simulator }) : null;
if (clock) {
  await clock.ready;
  console.log(`[Simulator] Always-live "demo" match running (${config.oversPerInnings} ov/inn, every ${config.ballIntervalMs}ms)`);
}

startSportmonksPolling({ token: config.sportmonksToken, pollMs: config.sportmonksPollMs, hub });

const server = http.createServer(createApp({ simulator, hub, llm, push }));
hub.attach(server);

server.listen(config.port, () => {
  console.log(`[Krikbuzz Live] Server listening on http://localhost:${config.port}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    await clock?.release().catch(() => {});
    hub.drain();
    server.close();
    bus.close();
    await disconnectDb();
    process.exit(0);
  });
}

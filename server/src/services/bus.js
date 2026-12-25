import { randomUUID } from 'node:crypto';

export function createMemoryBus() {
  const handlers = new Set();
  return {
    publish: (payload) => handlers.forEach((h) => h(payload)),
    subscribe: (h) => handlers.add(h),
    close() {},
  };
}

export async function createRedisBus(url, channel = 'krikbuzz:events') {
  const { default: Redis } = await import('ioredis');
  const pub = new Redis(url, { maxRetriesPerRequest: 2 });
  const sub = new Redis(url);
  const handlers = new Set();
  const id = randomUUID().slice(0, 8);

  for (const c of [pub, sub]) c.on('error', (e) => console.error(`[redis ${id}]`, e.message));
  await sub.subscribe(channel);
  sub.on('message', (_ch, text) => {
    try {
      const payload = JSON.parse(text);
      handlers.forEach((h) => h(payload));
    } catch {
      // ignore invalid JSON
    }
  });

  console.log('[Bus] Redis Pub/Sub enabled');
  return {
    publish: (payload) => pub.publish(channel, JSON.stringify(payload)).catch((e) => console.error('[redis publish]', e.message)),
    subscribe: (h) => handlers.add(h),
    close: () => {
      pub.disconnect();
      sub.disconnect();
    },
  };
}

export const createBus = (redisUrl) => (redisUrl ? createRedisBus(redisUrl) : createMemoryBus());

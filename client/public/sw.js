const CACHE = 'krikbuzz-pro-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(['/', '/index.html', '/manifest.webmanifest', '/icon.svg'])).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw new Error('Offline');
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.headers.get('upgrade') === 'websocket') return;

  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/api/matches') && (url.pathname.endsWith('/scorecard') || url.pathname === '/api/matches')) {
      event.respondWith(networkFirst(request));
      return;
    }
    if (url.pathname.startsWith('/api/')) return;
    event.respondWith(networkFirst(request));
  }
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'WICKET!', body: 'A wicket just fell on Krikbuzz Live.' };
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      if (wins.some((w) => w.visibilityState === 'visible')) return;
      return self.registration.showNotification(data.title, {
        body: data.body,
        icon: '/icon.svg',
        tag: 'krikbuzz-wicket',
        renotify: true,
      });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) =>
      wins.length ? wins[0].focus() : self.clients.openWindow('/')
    )
  );
});

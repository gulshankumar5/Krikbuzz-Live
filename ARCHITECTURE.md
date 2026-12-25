# Architecture — Krikbuzz Live

## System Overview

```mermaid
flowchart LR
  Web["React + Vite PWA<br/>(Service Worker + Offline Cache)"] --> API["Express API (/api/*)"]
  Web --> WS["WebSocket Hub (/ws)"]
  API --> DB[("MongoDB / Mongoose")]
  WS --> DB
  Sim["Simulator + Match Clock Lease"] --> DB
  Sim --> Wiring["Event Wiring (Non-blocking)"]
  Wiring --> Bus["Event Bus (Memory / Redis Pub/Sub)"]
  Bus --> WS
  Wiring --> LLM["LLM Service (Budgeted + Grounded)"]
  Wiring --> Push["Web Push (VAPID)"]
  Sync["Sportmonks Live Sync"] --> WS
```

## Reconnect Catch-Up Protocol (`since=<seq>`)
1. Client opens `/ws?matchId=demo&since=N`.
2. Hub adds the socket to the match room **before** querying MongoDB, placing any incoming live balls into a per-socket buffer.
3. Hub streams all balls with `seq > N` from a MongoDB cursor in ascending `seq` order, applying backpressure every 200 balls.
4. Hub drains buffered live balls deduplicated by `seq` (`seq > lastSent`), then emits `{"type":"synced","lastSeq":...}` and switches to direct live delivery.
5. If a live connection ever observes a sequence jump (`seq > lastSent + 1`), the hub automatically triggers a gap replay before forwarding newer deliveries.

## Data Model & Indexes
* **`balls`**: `{ matchId, seq }` (unique), `{ matchId, loop, innings, over }`
* **`predictions`**: `{ userId, matchId, loop, innings, over }` (unique — enforces 1 pick per fan per over even under concurrent clicks), `{ matchId, scored, loop, innings, over }`
* **`users`**: `{ email }` (unique)
* **`chatmessages`**: `{ matchId, createdAt: -1 }`
* **`inningssummaries`**: `{ matchId, loop, innings }` (unique)
* **`leases`**: `_id = matchId` (ensures only one server bowls when scaling horizontally)

## What Breaks First at 100,000 Fans
1. **Single-process WebSocket fan-out**: 100k sockets x 1 ball/2.5s = 40k writes/sec on one event loop. **Fix:** Run multiple stateless WS instances behind a load balancer with `REDIS_URL` enabled (already supported via `bus.js` + `clock.js`).
2. **Reconnect thundering herd**: Simultaneous reconnects after a deploy hit MongoDB. **Fix:** Randomized jitter on `1012` close (already in `useMatch.js`), Redis ring-buffer for recent balls, and CDN/edge caching for `/scorecard`.
3. **Per-request auth DB reads & prediction scoring**: 100k fans predicting before an over spikes DB reads/writes. **Fix:** Cache `tokenVersion` in Redis with pub/sub invalidation and store the live leaderboard in a Redis Sorted Set (`ZINCRBY`).
4. **In-memory rate limiters**: Move sliding-window chat/ask/auth rate limiters to Redis Lua scripts so limits stay global across instances.

# Krikbuzz Live — Real-Time Cricket Match Centre

A mobile-first, broadcast-grade cricket match centre built on the **MERN stack** (MongoDB, Express, React PWA, Node.js) with native WebSockets, lossless sequence catch-up, live batters & bowler scorecards, Sportmonks live-match sync with team flags/logos, over predictions & leaderboard, multilingual moderated fan chat, strictly grounded AI Q&A ("Ask the Match"), and single-container **Docker + Render** deployment.

## Highlights

* **Live Broadcast UI (Desktop + Mobile 360px+):** Custom cricket stumps & ball brand emblem, country flags & franchise logos, live batters at the crease (`*` strike indicator), current bowler, full scorecard with Fall of Wickets, Win Probability gauge, SVG Worm & Over charts, Dark/Light themes, and mobile bottom navigation.
* **Real Live Matches + Always-Live Demo:** Integrates Sportmonks Cricket API v2.0 (10s fast live polling, strict finished/DLS match detection, clean toss formatting) alongside an always-live simulated demo match (`demo`).
* **Lossless Real-Time Engine:** Native WebSockets (`/ws?matchId=<id>&since=<seq>`) with MongoDB cursor catch-up, sequence deduplication, and Redis Pub/Sub horizontal scaling (`REDIS_URL` + MongoDB lease clock).
* **Interactive Fan Zone:** Over-by-over predictions (`0-5`, `6-10`, `11+`) with race-safe locks and live streak leaderboard; multilingual moderated fan chat (English, Hindi, Hinglish, Devanagari + `5 msgs / 10s` rate limit); zero-hallucination **Ask the Match** with voice input & read-aloud.
* **Auth & RBAC:** JWT Bearer + `HttpOnly SameSite=Strict` cookie sessions, `bcryptjs` hashing, `fan` role enforced on signup, seeded `admin` account with live Admin Match Controls.

## Quick Start (Local Development)

Needs **Node.js 18+** (Node 20/22 recommended).

```bash

# 1. Install server & client dependencies
npm run install:all

# 2. Run automated tests
npm test

# 3. Start backend (Terminal 1 — http://localhost:4000)
npm run dev:server

# . Start frontend (Terminal 2 — http://localhost:5173)
npm run dev:client
```

* Leave `MONGODB_URI` blank locally to run with an automatic in-memory MongoDB.
* Seeded Admin credentials: `admin@krikbuzz.live` / `Admin@123`.

## Deploy to Render (Docker — Single URL)

1. Create a free **MongoDB Atlas (M0)** cluster, allow `0.0.0.0/0` in Network Access, and copy your `MONGODB_URI`.
2. Push this folder to GitHub (`.env` is gitignored).
3. On **Render.com**, click **New + -> Web Service** (or **Blueprint**), select your repo, and Render will automatically build `Dockerfile` (React PWA + Express API + WebSockets on one URL).
4. Set Environment Variables in Render:
   * `MONGODB_URI` — your MongoDB Atlas URI
   * `JWT_SECRET` — any 32+ character random string
   * `ADMIN_EMAIL` / `ADMIN_PASSWORD` — your admin credentials
   * `SPORTMONKS_API_TOKEN` *(optional)* — for real live cricket matches (`SPORTMONKS_POLL_MS=10000`)
   * `LLM_API_KEY` *(optional)* — for AI commentary & query planning

## Tests & Load Benchmark

```bash
npm test                     # 7 unit & integration tests (isolated in-memory MongoDB)
npm run test:contract        # Live API & WebSocket contract suite
npm run load -- 50 25        # 50-client real-time WebSocket + drop/reconnect benchmark
```

See [ARCHITECTURE.md](ARCHITECTURE.md) and [WALKTHROUGH.md](WALKTHROUGH.md) for architecture diagrams and system design trade-offs.

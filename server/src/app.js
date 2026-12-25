import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityHeaders } from './middleware/security.js';
import { authRouter } from './routes/auth.js';
import { matchesRouter } from './routes/matches.js';
import { pushRouter } from './routes/push.js';
import { createModerator } from './services/moderation.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp({ simulator, hub, llm, push, chatLimit, askLimit, authLimit }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true }));
  app.use(securityHeaders);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/time', (_req, res) => res.json({ now: Date.now() }));

  app.use('/api/auth', authRouter({ rateLimit: authLimit }));
  app.use('/api/push', pushRouter({ push }));
  app.use('/api/matches', matchesRouter({ simulator, hub, moderate: createModerator({ llm }), llm, chatLimit, askLimit }));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found' }));

  // Serve built React PWA in production (single URL Docker/Render deployment)
  if (fs.existsSync(clientDist)) {
    app.use(
      express.static(clientDist, {
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

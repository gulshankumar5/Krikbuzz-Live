import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ballCursor, getSnapshot, isKnownMatch, listAllMatches } from '../services/matchService.js';
import { ballToJson } from '../models/Ball.js';
import { leaderboard, myPredictions, nextOver, PredictionError, submitPrediction } from '../services/predictions.js';
import { ChatMessage, chatToJson } from '../models/ChatMessage.js';
import { createRateLimiter } from '../services/rateLimit.js';
import { askTheMatch } from '../services/ask.js';
import { config } from '../config.js';

export function matchesRouter({ simulator, hub, moderate, llm, chatLimit = { max: 5, windowMs: 10_000 }, askLimit = { max: 20, windowMs: 60_000 } }) {
  const router = Router();
  const oversPerInnings = simulator.oversPerInnings;
  const chatLimiter = createRateLimiter(chatLimit);
  const askLimiter = createRateLimiter(askLimit);
  setInterval(() => { chatLimiter.sweep(); askLimiter.sweep(); }, 60_000).unref();

  router.get('/', async (_req, res, next) => {
    try {
      res.json({ matches: await listAllMatches(oversPerInnings) });
    } catch (err) {
      next(err);
    }
  });

  router.use('/:id', (req, res, next) => {
    if (!isKnownMatch(req.params.id)) return res.status(404).json({ error: 'Match not found' });
    next();
  });

  router.get('/:id/balls', async (req, res, next) => {
    try {
      const since = req.query.since === undefined ? 0 : Number(req.query.since);
      if (!Number.isInteger(since) || since < 0) {
        return res.status(400).json({ error: 'since must be a non-negative integer' });
      }
      const cursor = ballCursor(req.params.id, since);
      const balls = [];
      for await (const doc of cursor) balls.push(ballToJson(doc));
      res.json({ balls });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/scorecard', async (req, res, next) => {
    try {
      res.json(await getSnapshot(req.params.id, oversPerInnings));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res, next) => {
    try {
      let override = null;
      if (req.body && (typeof req.body.batRuns === 'number' || req.body.wicket || req.body.extraType)) {
        override = {
          legal: req.body.legal !== undefined ? Boolean(req.body.legal) : true,
          batRuns: Number(req.body.batRuns) || 0,
          extraRuns: Number(req.body.extraRuns) || 0,
          extraType: req.body.extraType || null,
          wicket: Boolean(req.body.wicket),
          dismissal: req.body.dismissal || null,
        };
      }
      const ball = await simulator.bowl(override);
      res.status(201).json({ ball });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/predictions', requireAuth, async (req, res, next) => {
    try {
      const { innings, over, bucket } = req.body || {};
      const p = await submitPrediction({
        userId: req.user.id,
        matchId: req.params.id,
        innings,
        over,
        bucket,
        oversPerInnings,
      });
      res.status(201).json({ prediction: { innings: p.innings, over: p.over, bucket: p.bucket } });
    } catch (err) {
      if (err instanceof PredictionError) return res.status(err.status).json({ error: err.message });
      next(err);
    }
  });

  router.get('/:id/predictions/mine', requireAuth, async (req, res, next) => {
    try {
      const [next, predictions] = await Promise.all([
        nextOver(req.params.id, oversPerInnings),
        myPredictions(req.params.id, req.user.id),
      ]);
      res.json({ next, predictions });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/leaderboard', async (req, res, next) => {
    try {
      res.json({ leaderboard: await leaderboard(req.params.id) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/chat', async (req, res, next) => {
    try {
      const filter = { matchId: req.params.id };
      if (config.chatTtlSeconds > 0) {
        filter.createdAt = { $gt: new Date(Date.now() - config.chatTtlSeconds * 1000) };
      }
      const rows = await ChatMessage.find(filter).sort({ createdAt: -1 }).limit(60).lean();
      res.json({ messages: rows.reverse().map(chatToJson) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/chat', requireAuth, async (req, res, next) => {
    try {
      const waitMs = chatLimiter.take(req.user.id);
      if (waitMs > 0) {
        res.set('Retry-After', String(Math.ceil(waitMs / 1000)));
        return res.status(429).json({ error: `Slow down: max 5 messages per 10 seconds (${Math.ceil(waitMs / 1000)}s)` });
      }
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) return res.status(400).json({ error: 'Write a message first' });
      if (text.length > 280) return res.status(400).json({ error: 'Keep messages under 280 characters' });

      const verdict = await moderate(text);
      if (!verdict.allowed) {
        return res.status(422).json({ error: 'Message blocked by moderation', reason: verdict.reason });
      }

      const saved = await ChatMessage.create({
        matchId: req.params.id,
        userId: req.user.id,
        name: req.user.name,
        role: req.user.role,
        text,
      });
      const message = chatToJson(saved);
      hub.broadcast(req.params.id, { type: 'chat', message });
      res.status(201).json({ message });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/ask', async (req, res, next) => {
    try {
      const waitMs = askLimiter.take(req.ip);
      if (waitMs > 0) {
        res.set('Retry-After', String(Math.ceil(waitMs / 1000)));
        return res.status(429).json({ error: 'Too many questions. Wait a few seconds.' });
      }
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question) return res.status(400).json({ error: 'question is required' });
      if (question.length > 200) return res.status(400).json({ error: 'Keep questions under 200 characters' });

      const { answer, query, source } = await askTheMatch({
        question,
        llm,
        oversPerInnings,
        matchId: req.params.id,
      });
      res.json({ answer, query, source });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import { Router } from 'express';

export function pushRouter({ push }) {
  const router = Router();
  router.get('/key', (_req, res) =>
    push?.enabled ? res.json({ key: push.publicKey }) : res.status(503).json({ error: 'Push notifications not configured' })
  );
  router.post('/subscribe', async (req, res, next) => {
    try {
      if (!push?.enabled) return res.status(503).json({ error: 'Push notifications not configured' });
      const ok = await push.subscribe(req.body?.subscription);
      if (!ok) return res.status(400).json({ error: 'Invalid subscription' });
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  router.post('/unsubscribe', async (req, res, next) => {
    try {
      if (typeof req.body?.endpoint === 'string') await push.unsubscribe(req.body.endpoint);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

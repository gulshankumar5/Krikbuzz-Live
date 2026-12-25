import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, publicUser } from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { clearSessionCookie, setSessionCookie } from '../middleware/security.js';
import { createRateLimiter } from '../services/rateLimit.js';

const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const DUMMY_HASH = bcrypt.hashSync('dummy-timing-password', 10);

export function authRouter({ rateLimit = { max: 25, windowMs: 15 * 60_000 } } = {}) {
  const router = Router();
  const limiter = createRateLimiter(rateLimit);
  setInterval(() => limiter.sweep(), 5 * 60_000).unref();

  router.post('/signup', async (req, res, next) => {
    try {
      const wait = limiter.take(`signup:${req.ip}`);
      if (wait) return res.status(429).json({ error: 'Too many signup attempts. Try again later.' });

      const { email, password, name } = req.body || {};
      if (!isEmail(email)) return res.status(400).json({ error: 'Enter a valid email address' });
      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be 6 to 128 characters' });
      }
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
        return res.status(400).json({ error: 'Display name is required (max 40 chars)' });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await User.create({ email: email.trim().toLowerCase(), name: name.trim(), passwordHash, role: 'fan' });
      const token = signToken(user);
      setSessionCookie(res, token);
      return res.status(201).json({ token, user: publicUser(user) });
    } catch (err) {
      if (err.code === 11000) return res.status(409).json({ error: 'Email is already registered' });
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      const wait = limiter.take(`login:${req.ip}:${String(email || '').toLowerCase()}`);
      if (wait) return res.status(429).json({ error: 'Too many login attempts. Try again later.' });

      const user = isEmail(email) ? await User.findOne({ email: email.trim().toLowerCase() }) : null;
      const ok = await bcrypt.compare(typeof password === 'string' ? password : '', user ? user.passwordHash : DUMMY_HASH);
      if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' });

      const token = signToken(user);
      setSessionCookie(res, token);
      return res.json({ token, user: publicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await User.findById(req.user.id);
      if (!user) return res.status(401).json({ error: 'Authentication required' });
      res.json({ user: publicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  return router;
}

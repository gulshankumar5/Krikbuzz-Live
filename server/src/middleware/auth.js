import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { COOKIE, readCookie } from './security.js';
import { User } from '../models/User.js';

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, name: user.name, tv: user.tokenVersion ?? 0 },
    config.jwtSecret,
    { algorithm: 'HS256', expiresIn: '7d' }
  );
}

export function verifyToken(token) {
  try {
    const p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    return { id: p.sub, role: p.role, name: p.name, tv: p.tv ?? 0 };
  } catch {
    return null;
  }
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : readCookie(req, COOKIE);
    const user = token ? verifyToken(token) : null;
    if (!user) return res.status(401).json({ error: 'Authentication required' });

    const current = await User.findById(user.id, { tokenVersion: 1, role: 1, name: 1 }).lean();
    if (!current || (current.tokenVersion ?? 0) !== user.tv) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = { id: user.id, role: current.role, name: current.name };
    next();
  } catch (err) {
    next(err);
  }
}

export const requireRole = (role) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role !== role) return res.status(403).json({ error: 'Admin role required' });
  next();
};

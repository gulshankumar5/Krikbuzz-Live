import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, '../../.env');
const serverEnv = path.resolve(__dirname, '../.env');
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
if (fs.existsSync(serverEnv)) dotenv.config({ path: serverEnv, override: true });

export const config = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: process.env.JWT_SECRET || 'krikbuzz-live-local-dev-secret-change-me-32chars',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123',
  ballIntervalMs: Math.min(3000, Math.max(500, Number(process.env.BALL_INTERVAL_MS) || 2500)),
  oversPerInnings: Math.min(20, Math.max(2, Number(process.env.OVERS_PER_INNINGS) || 5)),
  runSimulator: process.env.RUN_SIMULATOR !== 'false',
  llmApiUrl: (process.env.LLM_API_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions').trim(),
  llmApiKey: (process.env.LLM_API_KEY || '').trim(),
  llmModel: (process.env.LLM_MODEL || 'gemini-flash-latest').trim(),
  llmDailyBudget: Number(process.env.LLM_DAILY_BUDGET) || 500,
  llmPerMinute: Number(process.env.LLM_PER_MIN) || 12,
  sportmonksToken: (process.env.SPORTMONKS_API_TOKEN || '').trim(),
  sportmonksPollMs: Math.max(5_000, Number(process.env.SPORTMONKS_POLL_MS) || 10_000),
  redisUrl: (process.env.REDIS_URL || '').trim(),
  vapidPublicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  vapidPrivateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
  vapidSubject: (process.env.VAPID_SUBJECT || '').trim(),
  chatTtlSeconds: Math.max(0, Number(process.env.CHAT_TTL_SECONDS) || 0),
};

if (config.nodeEnv === 'production' && config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

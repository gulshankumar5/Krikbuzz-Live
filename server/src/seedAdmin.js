import bcrypt from 'bcryptjs';
import { User } from './models/User.js';

export async function seedAdmin({ adminEmail, adminPassword }) {
  if (!adminEmail || !adminPassword) return;
  const email = adminEmail.toLowerCase();
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await User.updateOne(
    { email },
    { $set: { role: 'admin', passwordHash }, $setOnInsert: { name: 'Match Director' } },
    { upsert: true }
  );
}

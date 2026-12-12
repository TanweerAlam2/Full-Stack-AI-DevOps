import { randomBytes, scrypt, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from './errors.js';
const derive = promisify(scrypt);
const hashToken = value => createHash('sha256').update(value).digest('hex');
export const publicUser = user => ({ id: user.id, name: user.name, email: user.email });

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  const [salt, hex] = stored.split(':');
  const key = await derive(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return key.length === expected.length && timingSafeEqual(key, expected);
}
export function passwordInput(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128)
    fail(400, 'password must contain 12–128 characters');
  return value;
}
export function emailInput(value) {
  if (typeof value !== 'string' || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
    fail(400, 'A valid email is required');
  return value.trim().toLowerCase();
}
export function createSession(db, userId, config) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = Date.now() + config.sessionHours * 3600000;
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
    .run(hashToken(token), userId, expiresAt);
  return `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${config.sessionHours * 3600}${config.production ? '; Secure' : ''}`;
}
function tokenFrom(req) {
  const value = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('sid='));
  const token = value?.slice(4);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}
export function authenticate(db, req) {
  const token = tokenFrom(req);
  if (!token) fail(401, 'Sign in required');
  const user = db.prepare(`SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?`).get(hashToken(token), Date.now());
  if (!user) fail(401, 'Session expired; sign in again');
  return user;
}
export function endSession(db, req, config) {
  const token = tokenFrom(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(token));
  return `sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${config.production ? '; Secure' : ''}`;
}
export class RateLimiter {
  constructor() { this.entries = new Map(); }
  hit(key, limit = 120, window = 60000) {
    const now = Date.now();
    let entry = this.entries.get(key);
    if (!entry || entry.until <= now) {
      if (this.entries.size >= 10000) {
        for (const [k, v] of this.entries) if (v.until <= now) this.entries.delete(k);
        if (this.entries.size >= 10000) fail(429, 'Server busy; try again later');
      }
      entry = { count: 0, until: now + window };
      this.entries.set(key, entry);
    }
    if (++entry.count > limit) fail(429, 'Too many requests; try again later');
  }
}

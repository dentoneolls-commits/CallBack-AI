import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { readStore, writeStore, type ProfileRecord } from './db.ts';

export interface AuthenticatedRequest extends Request {
  user?: ProfileRecord;
  sessionToken?: string;
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(secret, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function createSession(userId: string): string {
  const store = readStore();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => new Date(s.expires_at).getTime() > now);
  store.sessions.push({ token, user_id: userId, expires_at: expiresAt });
  writeStore(store);
  return token;
}

export function revokeSession(token: string): void {
  const store = readStore();
  store.sessions = store.sessions.filter((s) => s.token !== token);
  writeStore(store);
}

export function sanitizeProfile(profile: ProfileRecord) {
  const { password_hash: _ignored, ...safe } = profile;
  return safe;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const store = readStore();
  const session = store.sessions.find((s) => s.token === token);
  if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  const profile = store.profiles.find((p) => p.id === session.user_id);
  if (!profile) {
    res.status(401).json({ error: 'User account not found' });
    return;
  }

  req.user = profile;
  req.sessionToken = token;
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges required' });
    return;
  }
  next();
}

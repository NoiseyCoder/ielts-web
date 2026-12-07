import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { get, now, publicUser, run, uuid, type PublicUser } from './db';

export const SESSION_COOKIE = 'ielts_session';
const JWT_SECRET = process.env.JWT_SECRET || 'ielts-prep-dev-secret-change-in-production';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthUser extends PublicUser {
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function createSession(userId: string, userAgent = '') {
  const id = uuid();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  run(
    'INSERT INTO sessions (id, user_id, user_agent, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
    id,
    userId,
    userAgent.slice(0, 300),
    expiresAt,
    now(),
  );
  const token = jwt.sign({ sub: userId, jti: id }, JWT_SECRET, { expiresIn: '7d' });
  return { id, token, expiresAt };
}

export function setSessionCookie(req: Request, res: Response, token: string, expiresAt: number) {
  const forwarded = req.headers['x-forwarded-proto'];
  const forwardedProto = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    // Tie the flag to the actual transport: HTTPS keeps Secure, while a LAN
    // HTTP demo (Android WebView or a phone browser) can still hold a session.
    secure: req.secure || forwardedProto === 'https',
    expires: new Date(expiresAt),
    path: '/',
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

function readToken(req: Request): string | null {
  const token = req.cookies?.[SESSION_COOKIE];
  return typeof token === 'string' && token.length > 0 ? token : null;
}

function resolveUser(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
    if (!payload.sub || !payload.jti) return null;
    const session = get<{ id: string; expires_at: number }>(
      'SELECT id, expires_at FROM sessions WHERE id = ?',
      payload.jti,
    );
    if (!session || Number(session.expires_at) < Date.now()) return null;
    const row = get('SELECT * FROM users WHERE id = ?', payload.sub);
    if (!row) return null;
    return { ...publicUser(row), sessionId: session.id };
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = readToken(req);
  const user = token ? resolveUser(token) : null;
  if (!user) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to continue.' } });
    return;
  }
  req.user = user;
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  const user = token ? resolveUser(token) : null;
  if (user) req.user = user;
  next();
}

export function destroySession(sessionId: string) {
  run('DELETE FROM sessions WHERE id = ?', sessionId);
}

export function verifyToken(token: string) {
  try {
    return jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
  } catch {
    return null;
  }
}

export function userFromToken(token: string | null | undefined): AuthUser | null {
  return token ? resolveUser(token) : null;
}

export function userFromCookieHeader(header: string | undefined): AuthUser | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === SESSION_COOKIE) return resolveUser(decodeURIComponent(rest.join('=')));
  }
  return null;
}

interface Bucket {
  count: number;
  reset: number;
}

const buckets = new Map<string, Bucket>();

export function rateLimit(limit: number, windowMs: number, key?: (req: Request) => string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const id = key ? key(req) : `${req.ip}:${req.path}:${req.method}`;
    const current = buckets.get(id);
    const nowMs = Date.now();
    if (!current || current.reset < nowMs) {
      buckets.set(id, { count: 1, reset: nowMs + windowMs });
      next();
      return;
    }
    current.count += 1;
    if (current.count > limit) {
      res.setHeader('Retry-After', Math.ceil((current.reset - nowMs) / 1000));
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in a moment.' } });
      return;
    }
    next();
  };
}

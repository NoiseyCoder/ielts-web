import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashCode,
  hashPassword,
  optionalAuth,
  rateLimit,
  requireAuth,
  setSessionCookie,
  verifyPassword,
} from '../auth';
import { get, now, publicUser, run, transaction, uuid } from '../db';
import { fail, validationError } from '../http';
import { sendVerificationEmail, sendVerificationSms, sixDigitCode } from '../mail';
import { emitToUser } from '../sockets';

const router = Router();
const usernamePattern = /^[a-zA-Z0-9_]{3,20}$/;
const phonePattern = /^\+?[0-9]{10,15}$/;

const registerSchema = z.object({
  username: z.string().trim().min(3).max(20).regex(usernamePattern, 'Username must be 3-20 letters, numbers or underscores.'),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().regex(phonePattern, 'Enter a valid phone number.').optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  displayName: z.string().trim().min(2, 'Enter your name.').max(60),
});

router.post('/register', rateLimit(5, 60 * 60 * 1000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the form and try again.');
    return;
  }
  const { username, email, password, displayName } = parsed.data;
  const phone = parsed.data.phone || null;
  if (get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', username)) {
    fail(res, 409, 'USERNAME_TAKEN', 'That username is already claimed.');
    return;
  }
  if (get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', email)) {
    fail(res, 409, 'EMAIL_TAKEN', 'An account with that email already exists.');
    return;
  }
  if (phone && get('SELECT id FROM users WHERE phone = ?', phone)) {
    fail(res, 409, 'PHONE_TAKEN', 'An account with that phone already exists.');
    return;
  }
  const id = uuid();
  run(
    `INSERT INTO users (id, username, email, phone, password_hash, display_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id,
    username,
    email,
    phone,
    hashPassword(password),
    displayName,
    now(),
  );
  const { token, expiresAt } = createSession(id, req.headers['user-agent'] || '');
  setSessionCookie(req, res, token, expiresAt);
  res.status(201).json({ user: publicUser(get('SELECT * FROM users WHERE id = ?', id)!) });
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username.'),
  password: z.string().min(1, 'Enter your password.'),
});

router.post('/login', rateLimit(10, 60 * 1000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the form and try again.');
    return;
  }
  const { identifier, password } = parsed.data;
  const row = get(
    'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?)',
    identifier,
    identifier,
  );
  if (!row || !verifyPassword(password, row.password_hash)) {
    fail(res, 401, 'INVALID_CREDENTIALS', 'That email or password does not match.');
    return;
  }
  const { token, expiresAt } = createSession(row.id, req.headers['user-agent'] || '');
  setSessionCookie(req, res, token, expiresAt);
  res.json({ user: publicUser(row) });
});

// Google sign-in: the Firebase Web SDK returns an ID token in the browser.
// Verify it against Google's public keys using only the public project id --
// no service account or client secret is needed for ID-token verification.
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'ielts-web-f1283';
const firebaseJwks = createRemoteJWKSet(
  new URL(
    process.env.FIREBASE_JWKS_URL ||
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
);
const googleSchema = z.object({ idToken: z.string().min(20, 'Google did not return a sign-in token.') });

router.post('/google', rateLimit(10, 60 * 1000), async (req, res) => {
  const parsed = googleSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Google sign-in failed.');
    return;
  }
  try {
    const { payload } = await jwtVerify(parsed.data.idToken, firebaseJwks, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
    });
    const claims = payload as Record<string, unknown>;
    const provider = claims.firebase && typeof claims.firebase === 'object'
      ? (claims.firebase as Record<string, unknown>).sign_in_provider
      : undefined;
    if (provider !== 'google.com') {
      fail(res, 401, 'INVALID_GOOGLE_TOKEN', 'Please sign in with a Google account.');
      return;
    }
    if (claims.email_verified !== true || typeof claims.email !== 'string' || !claims.email) {
      fail(res, 401, 'EMAIL_NOT_VERIFIED', 'Your Google email must be verified before signing in.');
      return;
    }
    const email = claims.email.toLowerCase();
    let row = get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', email);
    if (!row) {
      const base = email.split('@')[0].replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const seed = base.length >= 3 ? base.slice(0, 17) : `user${base}`;
      let username = seed;
      let suffix = 1;
      while (get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', username)) {
        username = `${seed.slice(0, 16)}${suffix++}`;
      }
      const id = uuid();
      const displayName = String(claims.name || email.split('@')[0]).slice(0, 60) || 'IELTS Learner';
      run(
        `INSERT INTO users (id, username, email, phone, password_hash, display_name, avatar_url, email_verified, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        id,
        username,
        email,
        null,
        hashPassword(randomBytes(24).toString('hex')),
        displayName,
        typeof claims.picture === 'string' ? claims.picture : null,
        now(),
      );
      row = get('SELECT * FROM users WHERE id = ?', id)!;
    } else if (!row.email_verified) {
      run('UPDATE users SET email_verified = 1 WHERE id = ?', row.id);
      row = get('SELECT * FROM users WHERE id = ?', row.id)!;
    }
    const { token, expiresAt } = createSession(row.id, req.headers['user-agent'] || '');
    setSessionCookie(req, res, token, expiresAt);
    res.json({ user: publicUser(row) });
  } catch {
    fail(res, 401, 'INVALID_GOOGLE_TOKEN', 'Google sign-in could not be verified. Please try again.');
  }
});

router.post('/logout', requireAuth, (req, res) => {
  destroySession(req.user!.sessionId);
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/session', optionalAuth, (req, res) => {
  if (!req.user) {
    res.json({ user: null, exp: 0, jti: null });
    return;
  }
  const session = get<{ expires_at: number }>('SELECT expires_at FROM sessions WHERE id = ?', req.user.sessionId);
  const { sessionId, ...user } = req.user;
  res.json({ user, exp: Math.floor(Number(session?.expires_at || 0) / 1000), jti: sessionId });
});

const channelSchema = z.object({ channel: z.enum(['email', 'phone']) });

router.post('/verify/request', requireAuth, rateLimit(3, 10 * 60 * 1000, (req) => `verify:${req.user?.id}`), async (req, res) => {
  const parsed = channelSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, 'Choose email or phone.');
    return;
  }
  const channel = parsed.data.channel;
  const destination = channel === 'email' ? req.user!.email : req.user!.phone;
  if (!destination) {
    fail(res, 400, 'MISSING_DESTINATION', channel === 'email' ? 'Add an email first.' : 'Add a phone number first.');
    return;
  }
  const code = sixDigitCode();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  run(
    'UPDATE verification_codes SET consumed_at = ? WHERE user_id = ? AND channel = ? AND consumed_at IS NULL',
    Date.now(),
    req.user!.id,
    channel,
  );
  run(
    `INSERT INTO verification_codes (id, user_id, channel, destination, code_hash, expires_at, attempts, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    uuid(),
    req.user!.id,
    channel,
    destination,
    hashCode(code),
    expiresAt,
    now(),
  );
  let previewUrl: string | undefined;
  let demo = false;
  if (channel === 'email') {
    const result = await sendVerificationEmail(destination, code);
    previewUrl = result.previewUrl;
    demo = result.demo;
  } else {
    const result = await sendVerificationSms(destination, code);
    demo = result.demo;
  }
  // Show the code whenever delivery is a local demo path (Ethereal / JSON mail /
  // no Twilio), even under NODE_ENV=production. Real SMTP or Twilio keeps it hidden.
  const showCode = process.env.NODE_ENV !== 'production' || demo || Boolean(previewUrl);
  res.json({
    sent: true,
    destination,
    channel,
    expiresAt,
    ...(showCode ? { devCode: code, previewUrl, demo } : { demo: false }),
  });
});

const confirmSchema = z.object({
  channel: z.enum(['email', 'phone']),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

router.post('/verify/confirm', requireAuth, (req, res) => {
  const parsed = confirmSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Enter the 6-digit code.');
    return;
  }
  const { channel, code } = parsed.data;
  const row = get(
    `SELECT * FROM verification_codes
     WHERE user_id = ? AND channel = ? AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    req.user!.id,
    channel,
  );
  if (!row) {
    fail(res, 400, 'NO_CODE', 'Request a new code first.');
    return;
  }
  if (Number(row.expires_at) < Date.now()) {
    fail(res, 400, 'CODE_EXPIRED', 'That code has expired. Request a new one.');
    return;
  }
  if (Number(row.attempts) >= 5) {
    fail(res, 429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Request a new code.');
    return;
  }
  if (String(row.code_hash) !== hashCode(code)) {
    run('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?', row.id);
    fail(res, 400, 'INVALID_CODE', 'That code is not correct.');
    return;
  }
  transaction(() => {
    run('UPDATE verification_codes SET consumed_at = ? WHERE id = ?', Date.now(), row.id);
    run(
      `UPDATE users SET ${channel === 'email' ? 'email_verified' : 'phone_verified'} = 1 WHERE id = ?`,
      req.user!.id,
    );
  });
  const user = publicUser(get('SELECT * FROM users WHERE id = ?', req.user!.id)!);
  emitToUser(user.id, 'verification:updated', { channel, verified: true });
  res.json({ user });
});

export default router;

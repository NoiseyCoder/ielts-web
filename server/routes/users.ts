import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth';
import { all, get, run } from '../db';
import { fail, validationError } from '../http';

const router = Router();

router.get('/username-available', (req, res) => {
  const raw = String(req.query.username || '').trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(raw)) {
    res.json({ available: false, reason: 'invalid', suggestions: [] });
    return;
  }
  const taken = Boolean(get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', raw));
  if (!taken) {
    res.json({ available: true, suggestions: [] });
    return;
  }
  const base = raw.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 14).toLowerCase() || 'candidate';
  const candidates = [`${base}_bd`, `${base}_ielts`, `${base}${Math.floor(10 + Math.random() * 89)}`];
  const suggestions = candidates
    .map((value) => value.slice(0, 20))
    .filter((value, index, list) => list.indexOf(value) === index)
    .filter((value) => !get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', value))
    .slice(0, 3);
  res.json({ available: false, reason: 'taken', suggestions });
});

router.get('/me', requireAuth, (req, res) => {
  const { sessionId, ...user } = req.user!;
  const counts = {
    posts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?', user.id)?.c || 0),
    comments: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM comments WHERE user_id = ?', user.id)?.c || 0),
    uploads: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM uploads WHERE user_id = ?', user.id)?.c || 0),
    attempts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM attempts WHERE user_id = ?', user.id)?.c || 0),
    bookings: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM bookings WHERE user_id = ?', user.id)?.c || 0),
  };
  res.json({ user, counts });
});

const patchSchema = z.object({
  displayName: z.string().trim().min(2).max(60).optional(),
  bio: z.string().trim().max(280).optional(),
  city: z.string().trim().max(60).optional(),
  targetBand: z.coerce.number().min(4).max(9).optional(),
  examDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  avatarUrl: z.string().trim().max(600).nullable().optional(),
  email: z.string().trim().max(120).optional().refine(
    (value) => !value || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value),
    'Enter a valid email address.',
  ),
  phone: z.string().trim().max(20).optional().refine(
    (value) => !value || /^\+?[0-9 ()-]{7,20}$/.test(value),
    'Enter a valid phone number.',
  ),
});

router.patch('/me', requireAuth, (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the form and try again.');
    return;
  }
  const columnMap: Record<string, string> = {
    displayName: 'display_name',
    bio: 'bio',
    city: 'city',
    targetBand: 'target_band',
    examDate: 'exam_date',
    avatarUrl: 'avatar_url',
    email: 'email',
    phone: 'phone',
  };
  const updates: string[] = [];
  const values: Array<string | number | null> = [];
  const current = get<{ email: string | null; phone: string | null }>(
    'SELECT email, phone FROM users WHERE id = ?', req.user!.id,
  );

  for (const [key, column] of Object.entries(columnMap)) {
    if (!(key in parsed.data)) continue;

    if (key === 'email' || key === 'phone') {
      const next = String(parsed.data[key] || '').trim() || null;
      const previous = current?.[key] ?? null;
      if (next === previous) continue;
      if (next) {
        const clash = get<{ id: string }>(
          `SELECT id FROM users WHERE LOWER(${column}) = LOWER(?) AND id <> ?`,
          next,
          req.user!.id,
        );
        if (clash) {
          fail(res, 409, 'ALREADY_IN_USE', `That ${key} is already linked to another account.`);
          return;
        }
      }
      updates.push(`${column} = ?`, `${key}_verified = 0`);
      values.push(next);
      continue;
    }

    updates.push(`${column} = ?`);
    values.push(parsed.data[key as keyof typeof parsed.data] as string | number | null);
  }
  if (updates.length === 0) {
    res.json({ user: req.user });
    return;
  }
  run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, ...values, req.user!.id);
  const row = get('SELECT * FROM users WHERE id = ?', req.user!.id)!;
  const { sessionId: _session, ...user } = req.user!;
  res.json({
    user: {
      ...user,
      displayName: row.display_name,
      bio: row.bio,
      city: row.city,
      targetBand: Number(row.target_band),
      examDate: row.exam_date,
      avatarUrl: row.avatar_url,
      email: row.email,
      phone: row.phone,
      emailVerified: Boolean(row.email_verified),
      phoneVerified: Boolean(row.phone_verified),
    },
  });
});

router.get('/:username', (req, res) => {
  const row = get(
    `SELECT id, username, display_name, avatar_url, target_band, city, bio, created_at
     FROM users WHERE LOWER(username) = LOWER(?)`,
    String(req.params.username),
  );
  if (!row) {
    fail(res, 404, 'NOT_FOUND', 'That profile does not exist.');
    return;
  }
  const counts = {
    posts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?', row.id)?.c || 0),
    comments: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM comments WHERE user_id = ?', row.id)?.c || 0),
    attempts: Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM attempts WHERE user_id = ?', row.id)?.c || 0),
  };
  res.json({
    user: {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      targetBand: Number(row.target_band),
      city: row.city,
      bio: row.bio,
      createdAt: row.created_at,
    },
    counts,
  });
});

export default router;

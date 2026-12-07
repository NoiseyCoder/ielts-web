import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../auth';
import { all, get, now, run, uuid } from '../db';
import { fail, validationError } from '../http';
import { emitToAll, emitToPost, emitToRoom } from '../sockets';

const router = Router();

function aggregate(targetType: string, targetId: string) {
  const row = get<{ average: number | null; count: number }>(
    'SELECT AVG(stars) AS average, COUNT(*) AS count FROM ratings WHERE target_type = ? AND target_id = ?',
    targetType,
    targetId,
  );
  return {
    average: row?.average == null ? 0 : Math.round(Number(row.average) * 10) / 10,
    count: Number(row?.count || 0),
  };
}

function targetExists(targetType: string, targetId: string): boolean {
  if (targetType === 'post') return Boolean(get('SELECT id FROM posts WHERE id = ?', targetId));
  if (targetType === 'center') return Boolean(get('SELECT id FROM centers WHERE id = ?', targetId));
  return targetType === 'app';
}

function notify(targetType: string, targetId: string, average: number, count: number) {
  const payload = { targetType, targetId, average, count };
  if (targetType === 'post') {
    emitToPost(targetId, 'rating:updated', payload);
  } else if (targetType === 'center') {
    emitToRoom('centers', 'rating:updated', payload);
  } else {
    emitToAll('rating:updated', payload);
  }
}

router.get('/:targetType/:targetId', optionalAuth, (req, res) => {
  const targetType = String(req.params.targetType);
  const targetId = String(req.params.targetId);
  if (!['post', 'center', 'app'].includes(targetType)) {
    fail(res, 400, 'VALIDATION', 'Unknown rating target.');
    return;
  }
  const summary = aggregate(targetType, targetId);
  const reviews = all(
    `SELECT ra.stars, ra.review, ra.created_at, u.username AS author_username,
            u.display_name AS author_display_name, u.avatar_url AS author_avatar_url
     FROM ratings ra JOIN users u ON u.id = ra.user_id
     WHERE ra.target_type = ? AND ra.target_id = ? AND ra.review != ''
     ORDER BY ra.created_at DESC LIMIT 12`,
    targetType,
    targetId,
  ).map((row: Record<string, any>) => ({
    stars: Number(row.stars),
    review: row.review,
    createdAt: row.created_at,
    author: {
      username: row.author_username,
      displayName: row.author_display_name,
      avatarUrl: row.author_avatar_url,
    },
  }));
  const mine = req.user
    ? get<{ stars: number; review: string }>(
        'SELECT stars, review FROM ratings WHERE target_type = ? AND target_id = ? AND user_id = ?',
        targetType,
        targetId,
        req.user.id,
      ) || null
    : null;
  res.json({ ...summary, mine: mine ? { stars: Number(mine.stars), review: mine.review } : null, reviews });
});

const ratingSchema = z.object({
  targetType: z.enum(['post', 'center', 'app']),
  targetId: z.string().min(1).max(120),
  stars: z.coerce.number().int().min(1).max(5),
  review: z.string().trim().max(500).optional().default(''),
});

router.post('/', requireAuth, (req, res) => {
  const parsed = ratingSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Choose a rating from 1 to 5.');
    return;
  }
  const { targetType, targetId, stars } = parsed.data;
  if (!targetExists(targetType, targetId)) {
    fail(res, 404, 'NOT_FOUND', 'That target does not exist.');
    return;
  }
  const existing = get<{ id: string }>(
    'SELECT id FROM ratings WHERE target_type = ? AND target_id = ? AND user_id = ?',
    targetType,
    targetId,
    req.user!.id,
  );
  if (existing) {
    run('UPDATE ratings SET stars = ?, review = ? WHERE id = ?', stars, parsed.data.review, existing.id);
  } else {
    run(
      'INSERT INTO ratings (id, target_type, target_id, user_id, stars, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      uuid(),
      targetType,
      targetId,
      req.user!.id,
      stars,
      parsed.data.review,
      now(),
    );
  }
  const summary = aggregate(targetType, targetId);
  notify(targetType, targetId, summary.average, summary.count);
  res.json({ ...summary, mine: { stars, review: parsed.data.review } });
});

export default router;

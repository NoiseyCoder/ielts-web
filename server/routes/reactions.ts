import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../auth';
import { get, now, run, uuid } from '../db';
import { fail, validationError } from '../http';
import { emitToFeed, emitToPost } from '../sockets';

const router = Router();

function counts(targetType: string, targetId: string) {
  const likes = Number(
    get<{ c: number }>(
      "SELECT COUNT(*) AS c FROM reactions WHERE target_type = ? AND target_id = ? AND type = 'LIKE'",
      targetType,
      targetId,
    )?.c || 0,
  );
  const dislikes = Number(
    get<{ c: number }>(
      "SELECT COUNT(*) AS c FROM reactions WHERE target_type = ? AND target_id = ? AND type = 'DISLIKE'",
      targetType,
      targetId,
    )?.c || 0,
  );
  return { likes, dislikes };
}

function targetPostId(targetType: string, targetId: string): string | null {
  if (targetType === 'post') {
    return get<{ id: string }>('SELECT id FROM posts WHERE id = ?', targetId)?.id || null;
  }
  if (targetType === 'lesson') {
    return get<{ id: string }>('SELECT id FROM lessons WHERE id = ?', targetId)?.id || null;
  }
  if (targetType === 'comment') {
    return get<{ post_id: string }>('SELECT post_id FROM comments WHERE id = ?', targetId)?.post_id || null;
  }
  return null;
}

const reactionSchema = z.object({
  targetType: z.enum(['post', 'lesson', 'comment']),
  targetId: z.string().uuid('That target does not exist.'),
  type: z.enum(['LIKE', 'DISLIKE']),
});

router.post('/', requireAuth, (req, res) => {
  const parsed = reactionSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the reaction and try again.');
    return;
  }
  const { targetType, targetId, type } = parsed.data;
  const postId = targetPostId(targetType, targetId);
  if (!postId) {
    fail(res, 404, 'NOT_FOUND', 'That target does not exist.');
    return;
  }
  const existing = get<{ id: string; type: string }>(
    'SELECT id, type FROM reactions WHERE target_type = ? AND target_id = ? AND user_id = ?',
    targetType,
    targetId,
    req.user!.id,
  );
  let myReaction: 'LIKE' | 'DISLIKE' | null = type;
  if (existing) {
    if (existing.type === type) {
      run('DELETE FROM reactions WHERE id = ?', existing.id);
      myReaction = null;
    } else {
      run('UPDATE reactions SET type = ? WHERE id = ?', type, existing.id);
    }
  } else {
    run(
      'INSERT INTO reactions (id, target_type, target_id, user_id, type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      uuid(),
      targetType,
      targetId,
      req.user!.id,
      type,
      now(),
    );
  }
  const next = counts(targetType, targetId);
  const payload = { targetType, targetId, ...next, myReaction };
  if (targetType === 'post' || targetType === 'comment') {
    emitToPost(postId, 'reaction:updated', payload);
  } else {
    emitToFeed('reaction:updated', payload);
  }
  res.json(payload);
});

router.get('/:targetType/:targetId', optionalAuth, (req, res) => {
  const targetType = String(req.params.targetType);
  const targetId = String(req.params.targetId);
  if (!['post', 'lesson', 'comment'].includes(targetType)) {
    fail(res, 400, 'VALIDATION', 'Unknown reaction target.');
    return;
  }
  const aggregate = counts(targetType, targetId);
  const mine = req.user
    ? get<{ type: 'LIKE' | 'DISLIKE' }>(
        'SELECT type FROM reactions WHERE target_type = ? AND target_id = ? AND user_id = ?',
        targetType,
        targetId,
        req.user.id,
      )?.type || null
    : null;
  res.json({ ...aggregate, myReaction: mine });
});

export default router;

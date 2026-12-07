import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../auth';
import { all, get, now, publicAuthor, run, uuid } from '../db';
import { fail, pageMeta, pageParams, validationError } from '../http';
import { emitToPost } from '../sockets';

const router = Router();

export function mapComment(row: Record<string, any>) {
  return {
    id: row.id,
    postId: row.post_id,
    parentId: row.parent_id,
    body: row.body,
    createdAt: row.created_at,
    author: publicAuthor(row),
  };
}

router.get('/:id/comments', optionalAuth, (req, res) => {
  const postId = String(req.params.id);
  const post = get<{ id: string; user_id: string; visibility: string }>(
    'SELECT id, user_id, visibility FROM posts WHERE id = ?', postId);
  if (!post || (post.visibility === 'followers' && post.user_id !== req.user?.id)) {
    fail(res, 404, 'NOT_FOUND', 'That post does not exist.');
    return;
  }
  const { page, pageSize, offset } = pageParams(req, 20, 100);
  const total = Number(
    get<{ c: number }>('SELECT COUNT(*) AS c FROM comments WHERE post_id = ?', postId)?.c || 0,
  );
  const rows = all<Record<string, any>>(
    `SELECT c.*, u.id AS author_id, u.username AS author_username, u.display_name AS author_display_name, u.avatar_url AS author_avatar_url
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.post_id = ? ORDER BY c.created_at ASC LIMIT ? OFFSET ?`,
    postId,
    pageSize,
    offset,
  );
  res.json({ items: rows.map(mapComment), ...pageMeta(page, pageSize, total) });
});

const createSchema = z.object({
  body: z.string().trim().min(1, 'Write a comment first.').max(2000),
  parentId: z.string().uuid().optional().nullable(),
});

router.post('/:id/comments', requireAuth, (req, res) => {
  const postId = String(req.params.id);
  const post = get<{ id: string }>('SELECT id FROM posts WHERE id = ?', postId);
  if (!post) {
    fail(res, 404, 'NOT_FOUND', 'That post does not exist.');
    return;
  }
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the comment and try again.');
    return;
  }
  if (parsed.data.parentId) {
    const parent = get<{ post_id: string }>('SELECT post_id FROM comments WHERE id = ?', parsed.data.parentId);
    if (!parent || parent.post_id !== post.id) {
      validationError(res, 'That reply target is not available.');
      return;
    }
  }
  const id = uuid();
  run(
    'INSERT INTO comments (id, post_id, user_id, parent_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    post.id,
    req.user!.id,
    parsed.data.parentId || null,
    parsed.data.body,
    now(),
  );
  const row = get(
    `SELECT c.*, u.id AS author_id, u.username AS author_username, u.display_name AS author_display_name, u.avatar_url AS author_avatar_url
     FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
    id,
  )!;
  const comment = mapComment(row);
  emitToPost(post.id, 'comment:created', { postId: post.id, comment });
  res.status(201).json({ comment });
});

export default router;

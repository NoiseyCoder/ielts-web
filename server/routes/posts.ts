import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../auth';
import { all, get, likePattern, now, publicAuthor, run, uuid } from '../db';
import { fail, pageMeta, pageParams, validationError } from '../http';
import { emitToFeed } from '../sockets';

const router = Router();

const POST_SELECT = `
  SELECT p.*,
    u.id AS author_id,
    u.username AS author_username,
    u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url,
    (SELECT COUNT(*) FROM reactions r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.type = 'LIKE') AS like_count,
    (SELECT COUNT(*) FROM reactions r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.type = 'DISLIKE') AS dislike_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
    (SELECT AVG(stars) FROM ratings ra WHERE ra.target_type = 'post' AND ra.target_id = p.id) AS rating_average,
    (SELECT COUNT(*) FROM ratings ra WHERE ra.target_type = 'post' AND ra.target_id = p.id) AS rating_count,
    (SELECT r.type FROM reactions r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.user_id = ?) AS my_reaction,
    (SELECT ra.stars FROM ratings ra WHERE ra.target_type = 'post' AND ra.target_id = p.id AND ra.user_id = ?) AS my_rating
  FROM posts p JOIN users u ON u.id = p.user_id
`;

export function mapPost(row: Record<string, any>) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    skill: row.skill,
    visibility: row.visibility,
    coverUrl: row.cover_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: publicAuthor(row),
    likeCount: Number(row.like_count || 0),
    dislikeCount: Number(row.dislike_count || 0),
    commentCount: Number(row.comment_count || 0),
    ratingAverage: row.rating_average == null ? null : Number(row.rating_average),
    ratingCount: Number(row.rating_count || 0),
    myReaction: row.my_reaction || null,
    myRating: row.my_rating == null ? null : Number(row.my_rating),
  };
}

export function getPost(id: string, userId = '') {
  const row = get(`${POST_SELECT} WHERE p.id = ?`, userId, userId, id);
  return row ? mapPost(row) : null;
}

export interface PostQuery {
  page?: number;
  pageSize?: number;
  category?: string;
  skill?: string;
  q?: string;
}

export function listPosts(userId: string, query: PostQuery) {
  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(24, Math.max(1, query.pageSize || 6));
  const offset = (page - 1) * pageSize;
  const where: string[] = ["p.visibility = 'public'"];
  const filterParams: Array<string | number> = [];
  if (query.category && query.category !== 'all') {
    where.push('p.category = ?');
    filterParams.push(query.category);
  }
  if (query.skill && query.skill !== 'all') {
    where.push('p.skill = ?');
    filterParams.push(query.skill);
  }
  if (query.q) {
    where.push("(p.title LIKE ? ESCAPE '\\' OR p.body LIKE ? ESCAPE '\\')");
    const pattern = likePattern(query.q);
    filterParams.push(pattern, pattern);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number(get<{ c: number }>(`SELECT COUNT(*) AS c FROM posts p ${clause}`, ...filterParams)?.c || 0);
  const rows = all<Record<string, any>>(
    `${POST_SELECT} ${clause} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
    userId,
    userId,
    ...filterParams,
    pageSize,
    offset,
  );
  return {
    items: rows.map(mapPost),
    ...pageMeta(page, pageSize, total),
  };
}

router.get('/', optionalAuth, (req, res) => {
  const { page, pageSize } = pageParams(req);
  res.json(
    listPosts(req.user?.id || '', {
      page,
      pageSize,
      category: String(req.query.category || 'all'),
      skill: String(req.query.skill || 'all'),
      q: String(req.query.q || '').trim(),
    }),
  );
});

const createSchema = z.object({
  title: z.string().trim().min(4, 'Give the post a title.').max(120),
  body: z.string().trim().min(1, 'Write something first.').max(5000),
  category: z.enum(['general', 'reading', 'listening', 'writing', 'speaking', 'resources']).default('general'),
  skill: z.enum(['general', 'reading', 'listening', 'writing', 'speaking']).default('general'),
  visibility: z.enum(['public', 'followers']).default('public'),
  coverUrl: z.string().trim().max(600).optional().or(z.literal('')),
});

router.post('/', requireAuth, (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the post and try again.');
    return;
  }
  const id = uuid();
  const timestamp = now();
  run(
    `INSERT INTO posts (id, user_id, title, body, category, skill, visibility, cover_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    req.user!.id,
    parsed.data.title,
    parsed.data.body,
    parsed.data.category,
    parsed.data.skill,
    parsed.data.visibility,
    parsed.data.coverUrl || null,
    timestamp,
    timestamp,
  );
  const post = getPost(id, req.user!.id)!;
  emitToFeed('post:created', { post });
  res.status(201).json({ post });
});

router.get('/:id', optionalAuth, (req, res) => {
  const post = getPost(String(req.params.id), req.user?.id || '');
  if (!post) {
    fail(res, 404, 'NOT_FOUND', 'That post does not exist.');
    return;
  }
  if (post.visibility === 'followers' && post.author.id !== req.user?.id) {
    fail(res, 404, 'NOT_FOUND', 'That post does not exist.');
    return;
  }
  res.json({ post });
});

router.delete('/:id', requireAuth, (req, res) => {
  const row = get<{ user_id: string }>('SELECT user_id FROM posts WHERE id = ?', String(req.params.id));
  if (!row) {
    fail(res, 404, 'NOT_FOUND', 'That post does not exist.');
    return;
  }
  if (row.user_id !== req.user!.id) {
    fail(res, 403, 'FORBIDDEN', 'You can only delete your own posts.');
    return;
  }
  run('DELETE FROM posts WHERE id = ?', String(req.params.id));
  res.json({ ok: true });
});

export default router;

import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth } from '../auth';
import { all, get, now, run } from '../db';
import { fail, pageMeta, pageParams, validationError } from '../http';

const router = Router();

function mapLesson(row: Record<string, any>) {
  return {
    id: row.id,
    title: row.title,
    skill: row.skill,
    topic: row.topic,
    description: row.description,
    youtubeId: row.youtube_id,
    durationSeconds: Number(row.duration_seconds || 0),
    thumbnailUrl: row.thumbnail_url,
    createdAt: row.created_at,
    progress: {
      positionSeconds: Number(row.position_seconds || 0),
      completed: Number(row.completed || 0) === 1,
    },
    likeCount: Number(row.like_count || 0),
    dislikeCount: Number(row.dislike_count || 0),
  };
}

const LESSON_SELECT = `
  SELECT l.*,
    COALESCE(lp.position_seconds, 0) AS position_seconds,
    COALESCE(lp.completed, 0) AS completed,
    (SELECT COUNT(*) FROM reactions r WHERE r.target_type = 'lesson' AND r.target_id = l.id AND r.type = 'LIKE') AS like_count,
    (SELECT COUNT(*) FROM reactions r WHERE r.target_type = 'lesson' AND r.target_id = l.id AND r.type = 'DISLIKE') AS dislike_count
  FROM lessons l
  LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = ?
`;

router.get('/', optionalAuth, (req, res) => {
  const { page, pageSize, offset } = pageParams(req, 6, 24);
  const skill = String(req.query.skill || 'all');
  const where = skill !== 'all' ? 'WHERE l.skill = ?' : '';
  const params: string[] = skill !== 'all' ? [skill] : [];
  const total = Number(
    get<{ c: number }>(`SELECT COUNT(*) AS c FROM lessons l ${where}`, ...params)?.c || 0,
  );
  const rows = all<Record<string, any>>(
    `${LESSON_SELECT} ${where} ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,
    req.user?.id || '',
    ...params,
    pageSize,
    offset,
  );
  res.json({ items: rows.map(mapLesson), ...pageMeta(page, pageSize, total) });
});

router.get('/:id', optionalAuth, (req, res) => {
  const row = get<Record<string, any>>(`${LESSON_SELECT} WHERE l.id = ?`, req.user?.id || '', String(req.params.id));
  if (!row) {
    fail(res, 404, 'NOT_FOUND', 'That lesson does not exist.');
    return;
  }
  res.json({ lesson: mapLesson(row) });
});

const progressSchema = z.object({
  positionSeconds: z.coerce.number().min(0).max(60 * 60 * 4),
  completed: z.boolean().optional().default(false),
});

router.post('/:id/progress', requireAuth, (req, res) => {
  const lesson = get<{ id: string }>('SELECT id FROM lessons WHERE id = ?', String(req.params.id));
  if (!lesson) {
    fail(res, 404, 'NOT_FOUND', 'That lesson does not exist.');
    return;
  }
  const parsed = progressSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the progress value.');
    return;
  }
  run(
    `INSERT INTO lesson_progress (user_id, lesson_id, position_seconds, completed, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, lesson_id) DO UPDATE SET
       position_seconds = excluded.position_seconds,
       completed = excluded.completed,
       updated_at = excluded.updated_at`,
    req.user!.id,
    lesson.id,
    Math.floor(parsed.data.positionSeconds),
    parsed.data.completed ? 1 : 0,
    now(),
  );
  res.json({ ok: true });
});

export default router;

import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth';
import { all, get, now, run, uuid } from '../db';
import { fail, pageMeta, pageParams, validationError } from '../http';

const router = Router();

const SUMMARY = `id, kind, title, subtitle, difficulty, time_limit_minutes, audio_url, youtube_id, created_at`;

function mapSummary(row: Record<string, any>) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    subtitle: row.subtitle,
    difficulty: row.difficulty,
    timeLimitMinutes: Number(row.time_limit_minutes),
    audioUrl: row.audio_url,
    youtubeId: row.youtube_id,
    createdAt: row.created_at,
  };
}

function mapAttempt(row: Record<string, any>) {
  return {
    id: row.id,
    testId: row.test_id,
    testTitle: row.test_title,
    kind: row.kind,
    score: Number(row.score),
    band: Number(row.band),
    timeTakenSeconds: Number(row.time_taken_seconds),
    createdAt: row.created_at,
  };
}

router.get('/attempts/me', requireAuth, (req, res) => {
  const rows = all<Record<string, any>>(
    `SELECT a.*, pt.title AS test_title, pt.kind
     FROM attempts a JOIN practice_tests pt ON pt.id = a.test_id
     WHERE a.user_id = ? ORDER BY a.created_at DESC LIMIT 40`,
    req.user!.id,
  );
  res.json({ items: rows.map(mapAttempt) });
});

router.get('/', (req, res) => {
  const { page, pageSize, offset } = pageParams(req, 6, 24);
  const where: string[] = [];
  const params: string[] = [];
  const kind = String(req.query.kind || 'all').toUpperCase();
  if (['READING', 'LISTENING', 'WRITING', 'SPEAKING'].includes(kind)) {
    where.push('kind = ?');
    params.push(kind);
  }
  const difficulty = String(req.query.difficulty || 'all');
  if (difficulty !== 'all') {
    where.push('difficulty = ?');
    params.push(difficulty);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number(get<{ c: number }>(`SELECT COUNT(*) AS c FROM practice_tests ${clause}`, ...params)?.c || 0);
  const rows = all<Record<string, any>>(
    `SELECT ${SUMMARY} FROM practice_tests ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset,
  );
  res.json({ items: rows.map(mapSummary), ...pageMeta(page, pageSize, total) });
});

router.get('/:id', (req, res) => {
  const row = get<Record<string, any>>('SELECT * FROM practice_tests WHERE id = ?', String(req.params.id));
  if (!row) {
    fail(res, 404, 'NOT_FOUND', 'That test does not exist.');
    return;
  }
  let payload: unknown = {};
  try {
    payload = JSON.parse(row.payload);
  } catch {
    payload = {};
  }
  res.json({ test: { ...mapSummary(row), payload } });
});

const attemptSchema = z.object({
  answers: z.record(z.string(), z.unknown()).default({}),
  score: z.coerce.number().min(0).default(0),
  band: z.coerce.number().min(0).max(9).default(0),
  timeTakenSeconds: z.coerce.number().min(0).default(0),
});

router.post('/:id/attempts', requireAuth, (req, res) => {
  const test = get<{ id: string; title: string; kind: string }>(
    'SELECT id, title, kind FROM practice_tests WHERE id = ?',
    String(req.params.id),
  );
  if (!test) {
    fail(res, 404, 'NOT_FOUND', 'That test does not exist.');
    return;
  }
  const parsed = attemptSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the attempt values.');
    return;
  }
  const id = uuid();
  run(
    `INSERT INTO attempts (id, user_id, test_id, score, band, answers, time_taken_seconds, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    req.user!.id,
    test.id,
    parsed.data.score,
    Math.round(parsed.data.band * 2) / 2,
    JSON.stringify(parsed.data.answers),
    Math.floor(parsed.data.timeTakenSeconds),
    now(),
  );
  const row = get<Record<string, any>>('SELECT * FROM attempts WHERE id = ?', id)!;
  res.status(201).json({
    attempt: { ...mapAttempt(row), testTitle: test.title, kind: test.kind },
  });
});

export default router;

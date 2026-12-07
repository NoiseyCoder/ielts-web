import { Router } from 'express';
import { get } from '../db';

const router = Router();

function count(table: string) {
  return Number(get<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`)?.c || 0);
}

router.get('/', (_req, res) => {
  const rating = get<{ average: number | null; count: number }>(
    "SELECT AVG(stars) AS average, COUNT(*) AS count FROM ratings WHERE target_type = 'app' AND target_id = 'ielts-prep-bd'",
  );
  res.json({
    users: count('users'),
    posts: count('posts'),
    comments: count('comments'),
    lessons: count('lessons'),
    centers: count('centers'),
    attempts: count('attempts'),
    appRating: {
      average: rating?.average == null ? 0 : Math.round(Number(rating.average) * 10) / 10,
      count: Number(rating?.count || 0),
    },
  });
});

export default router;

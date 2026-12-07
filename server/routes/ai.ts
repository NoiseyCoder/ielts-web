import { Router } from 'express';
import { z } from 'zod';
import { coach } from '../ai';
import { rateLimit, requireAuth } from '../auth';
import { validationError } from '../http';

const router = Router();

const coachSchema = z.object({
  message: z.string().trim().min(1, 'Ask the coach something.').max(800),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(1200) }))
    .max(6)
    .optional()
    .default([]),
});

router.post('/coach', requireAuth, rateLimit(12, 60 * 1000, (req) => `ai:${req.user?.id}`), async (req, res) => {
  const parsed = coachSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error.issues[0]?.message || 'Check the message.');
    return;
  }
  const messages = [...parsed.data.history, { role: 'user' as const, content: parsed.data.message }];
  const result = await coach(messages);
  res.json(result);
});

export default router;

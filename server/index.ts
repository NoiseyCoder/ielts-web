import 'dotenv/config';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { get, UPLOAD_DIR } from './db';
import { yoga } from './graphql';
import { fail } from './http';
import aiRoutes from './routes/ai';
import authRoutes from './routes/auth';
import bookingsRoutes from './routes/bookings';
import centersRoutes from './routes/centers';
import commentsRoutes from './routes/comments';
import lessonsRoutes from './routes/lessons';
import postsRoutes from './routes/posts';
import practiceRoutes from './routes/practice';
import ratingsRoutes from './routes/ratings';
import reactionsRoutes from './routes/reactions';
import reportsRoutes from './routes/reports';
import statsRoutes from './routes/stats';
import uploadsRoutes from './routes/uploads';
import usersRoutes from './routes/users';
import { seed } from './seed';
import { initSockets } from './sockets';

const here = fileURLToPath(new URL('.', import.meta.url));
const app = express();

app.set('trust proxy', 1);
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'IELTS Prep BD API', version: '1.0.0' });
});

app.use('/uploads', (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/posts', commentsRoutes);
app.use('/api/reactions', reactionsRoutes);
app.use('/api/ratings', ratingsRoutes);
app.use('/api/uploads', uploadsRoutes);
app.use('/api/lessons', lessonsRoutes);
app.use('/api/practice', practiceRoutes);
app.use('/api', bookingsRoutes);
app.use('/api/centers', centersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/stats', statsRoutes);
app.use('/graphql', yoga as unknown as express.RequestHandler);

app.use('/api', (req, res) => {
  fail(res, 404, 'NOT_FOUND', `No endpoint for ${req.method} ${req.originalUrl}.`);
});

const dist = resolve(here, '../dist');
app.use(express.static(dist));
app.get(/.*/, (req, res, next) => {
  if (req.path.startsWith('/graphql') || req.path.startsWith('/uploads')) {
    next();
    return;
  }
  res.sendFile(resolve(dist, 'index.html'));
});

app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  if (res.headersSent) return;
  if (error?.type === 'entity.too.large') {
    fail(res, 413, 'PAYLOAD_TOO_LARGE', 'That request is too large.');
    return;
  }
  fail(res, 500, 'SERVER_ERROR', 'Something went wrong on our side.');
});

const port = Number(process.env.PORT || 8787);

if (Number(get<{ c: number }>('SELECT COUNT(*) AS c FROM users')?.c || 0) === 0) {
  seed();
}

const server = createServer(app);
initSockets(server);

server.listen(port, '0.0.0.0', () => {
  console.log(`API ready on http://localhost:${port}`);
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .filter((entry) => entry.family === 'IPv4' && !entry.internal)
    .map((entry) => entry.address);
  for (const address of addresses) {
    console.log(`Phone app: http://${address}:3000`);
  }
});

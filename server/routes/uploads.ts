import { Router } from 'express';
import { requireAuth } from '../auth';
import { all, get, now, run, uuid } from '../db';
import { fail, pageMeta, pageParams } from '../http';
import { putFile, upload } from '../storage';

const router = Router();

router.post('/', requireAuth, (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (error) {
      if (error.message === 'UNSUPPORTED_FILE') {
        fail(res, 400, 'UNSUPPORTED_FILE', 'Upload an image or a PDF.');
        return;
      }
      if (error.code === 'LIMIT_FILE_SIZE') {
        fail(res, 413, 'FILE_TOO_LARGE', 'Files must be 8 MB or smaller.');
        return;
      }
      next(error);
      return;
    }
    if (!req.file) {
      fail(res, 400, 'NO_FILE', 'Choose a file first.');
      return;
    }
    putFile(req.file)
      .then((stored) => {
        const id = uuid();
        run(
          `INSERT INTO uploads (id, user_id, file_name, mime_type, size_bytes, url, provider, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          id,
          req.user!.id,
          stored.fileName,
          stored.mimeType,
          stored.sizeBytes,
          stored.url,
          stored.provider,
          now(),
        );
        res.status(201).json({
          upload: {
            id,
            fileName: stored.fileName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            url: stored.url,
            provider: stored.provider,
            createdAt: now(),
          },
        });
      })
      .catch((uploadError) => {
        console.error('upload failed', uploadError);
        fail(res, 502, 'UPLOAD_FAILED', 'The file could not be stored. Try again.');
      });
  });
});

router.get('/me', requireAuth, (req, res) => {
  const { page, pageSize, offset } = pageParams(req, 12, 48);
  const total = Number(
    get<{ c: number }>('SELECT COUNT(*) AS c FROM uploads WHERE user_id = ?', req.user!.id)?.c || 0,
  );
  const rows = all<Record<string, any>>(
    `SELECT id, file_name, mime_type, size_bytes, url, provider, created_at
     FROM uploads WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    req.user!.id,
    pageSize,
    offset,
  );
  res.json({
    items: rows.map((row: Record<string, any>) => ({
      id: row.id,
      fileName: row.file_name,
      mimeType: row.mime_type,
      sizeBytes: Number(row.size_bytes),
      url: row.url,
      provider: row.provider,
      createdAt: row.created_at,
    })),
    ...pageMeta(page, pageSize, total),
  });
});

export default router;

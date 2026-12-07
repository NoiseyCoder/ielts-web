import type { Request, Response } from 'express';

export function pageParams(req: Request, defaultSize = 6, maxSize = 24) {
  const rawPage = Number.parseInt(String(req.query.page ?? '1'), 10);
  const rawSize = Number.parseInt(String(req.query.pageSize ?? defaultSize), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const pageSize = Number.isFinite(rawSize) && rawSize > 0 ? Math.min(rawSize, maxSize) : defaultSize;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function pageMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function fail(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ error: { code, message } });
}

export function validationError(res: Response, message: string) {
  fail(res, 400, 'VALIDATION', message);
}

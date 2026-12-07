import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = resolve(here, '..', 'data');
export const UPLOAD_DIR = resolve(DATA_DIR, 'uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });

const databasePath =
  process.env.DATABASE_PATH ||
  (process.env.NODE_ENV === 'test' ? ':memory:' : resolve(DATA_DIR, 'ielts.db'));

export const db = new DatabaseSync(databasePath);
db.exec(readFileSync(resolve(here, 'schema.sql'), 'utf8'));

export type Row = Record<string, any>;
type SqlValue = string | number | bigint | null | Uint8Array;

export function all<T = Row>(sql: string, ...params: SqlValue[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

export function get<T = Row>(sql: string, ...params: SqlValue[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: SqlValue[]) {
  return db.prepare(sql).run(...params);
}

export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const bool = (value: unknown) => Number(value) === 1;

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function likePattern(value: string) {
  return `%${value.replace(/[%_]/g, (match) => `\\${match}`)}%`;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  phone?: string;
  avatarUrl: string | null;
  targetBand: number;
  examDate: string | null;
  city: string;
  bio: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

export function publicUser(row: Row): PublicUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    phone: row.phone,
    avatarUrl: row.avatar_url ?? null,
    targetBand: Number(row.target_band),
    examDate: row.exam_date ?? null,
    city: row.city,
    bio: row.bio ?? '',
    emailVerified: bool(row.email_verified),
    phoneVerified: bool(row.phone_verified),
    createdAt: row.created_at,
  };
}

export function publicAuthor(row: Row, prefix = 'author_') {
  return {
    id: row[`${prefix}id`] ?? '',
    username: row[`${prefix}username`],
    displayName: row[`${prefix}display_name`],
    avatarUrl: row[`${prefix}avatar_url`] ?? null,
  };
}

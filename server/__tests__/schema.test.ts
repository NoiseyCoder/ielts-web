import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');

describe('database schema', () => {
  it('contains every required table', () => {
    for (const table of [
      'users', 'sessions', 'verification_codes', 'posts', 'comments', 'reactions',
      'ratings', 'uploads', 'lessons', 'lesson_progress', 'practice_tests',
      'attempts', 'centers', 'bookings',
    ]) {
      expect(schema).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
    }
  });

  it('enforces one reaction and one rating per user per target', () => {
    expect(schema).toMatch(/UNIQUE \(target_type, target_id, user_id\)/);
  });

  it('keeps the username, email and phone unique', () => {
    expect(schema).toMatch(/username\s+TEXT NOT NULL UNIQUE/);
    expect(schema).toMatch(/email\s+TEXT NOT NULL UNIQUE/);
    expect(schema).toMatch(/phone\s+TEXT UNIQUE/);
  });

  it('declares the indexes used by the feed and profile', () => {
    expect(schema).toContain('idx_posts_created');
    expect(schema).toContain('idx_comments_post');
    expect(schema).toContain('idx_reactions_target');
  });
});

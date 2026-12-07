import { describe, expect, it } from 'vitest';
import { hashCode, hashPassword, verifyPassword } from '../auth';

describe('password hashing', () => {
  it('accepts the right password and rejects a wrong one', () => {
    const stored = hashPassword('demo1234');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('demo1234', stored)).toBe(true);
    expect(verifyPassword('demo12345', stored)).toBe(false);
  });

  it('never stores the plaintext password', () => {
    const stored = hashPassword('secret-value');
    expect(stored).not.toContain('secret-value');
  });
});

describe('verification code hashing', () => {
  it('is deterministic and different per code', () => {
    expect(hashCode('123456')).toBe(hashCode('123456'));
    expect(hashCode('123456')).not.toBe(hashCode('654321'));
    expect(hashCode('123456')).toHaveLength(64);
  });
});

import { describe, expect, it } from 'vitest';
import { formatBand, formatDate, formatDuration, initials, roundBand, truncate } from '../lib/format';

describe('band formatting', () => {
  it('rounds to the nearest half band', () => {
    expect(roundBand(6.24)).toBe(6);
    expect(roundBand(6.25)).toBe(6.5);
    expect(roundBand(6.75)).toBe(7);
    expect(roundBand(7.1)).toBe(7);
  });

  it('shows one decimal or an em dash', () => {
    expect(formatBand(6.5)).toBe('6.5');
    expect(formatBand(7)).toBe('7.0');
    expect(formatBand(null)).toBe('—');
  });
});

describe('display helpers', () => {
  it('builds initials from a display name', () => {
    expect(initials('Nadia Rahman')).toBe('NR');
    expect(initials('Demo')).toBe('D');
  });

  it('formats date-only strings without a timezone shift', () => {
    expect(formatDate('2026-12-07')).toContain('2026');
    expect(formatDate('2026-12-07')).toContain('Dec');
  });

  it('formats durations', () => {
    expect(formatDuration(600)).toBe('10 min');
    expect(formatDuration(3723)).toBe('1h 2m');
  });

  it('truncates long text on a word boundary', () => {
    expect(truncate('one two three four', 8)).toBe('one two…');
    expect(truncate('short', 20)).toBe('short');
  });
});

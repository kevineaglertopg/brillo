import { describe, expect, it } from 'vitest';
import { VERSES, verseOfTheDay } from '@/lib/verses';

describe('verse of the day', () => {
  it('stays the same during a day in Chile and changes at midnight there', () => {
    // Chile is UTC-3 in December
    const morning = verseOfTheDay(new Date('2026-12-22T12:00:00Z'));
    expect(verseOfTheDay(new Date('2026-12-23T02:59:00Z'))).toBe(morning);
    expect(verseOfTheDay(new Date('2026-12-23T03:01:00Z'))).not.toBe(morning);
  });
  it('shows every verse before repeating', () => {
    const start = Date.parse('2026-12-01T15:00:00Z');
    expect(new Set(VERSES.map((_, i) => verseOfTheDay(new Date(start + i * 864e5)))).size).toBe(VERSES.length);
  });
});

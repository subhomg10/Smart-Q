import { describe, expect, it } from 'vitest';
import { durationBetween, durationBetweenPrecise } from '@/lib/format';

describe('durationBetween', () => {
  it('formats minutes and hours as elapsed duration rather than relative time', () => {
    const start = '2026-11-22T10:00:00.000Z';
    expect(durationBetween(start, '2026-11-22T10:00:30.000Z')).toBe('<1 min');
    expect(durationBetween(start, '2026-11-22T10:17:00.000Z')).toBe('17 min');
    expect(durationBetween(start, '2026-11-22T11:25:00.000Z')).toBe('1 hr 25 min');
  });

  it('uses the injected current time for running durations and clamps future timestamps', () => {
    expect(durationBetween('2026-11-22T10:00:00.000Z', null, Date.parse('2026-11-22T10:45:00.000Z'))).toBe('45 min');
    expect(durationBetween('2026-11-22T11:00:00.000Z', null, Date.parse('2026-11-22T10:45:00.000Z'))).toBe('<1 min');
  });

  it('returns null for missing or invalid timestamps', () => {
    expect(durationBetween(null)).toBeNull();
    expect(durationBetween('not-a-date')).toBeNull();
  });
});


describe('durationBetweenPrecise', () => {
  it('shows seconds and advances with the supplied clock', () => {
    const start = '2026-11-22T10:00:00.000Z';
    expect(durationBetweenPrecise(start, null, Date.parse('2026-11-22T10:00:01.000Z'))).toBe('1 sec');
    expect(durationBetweenPrecise(start, null, Date.parse('2026-11-22T10:01:07.000Z'))).toBe('1 min 7 sec');
    expect(durationBetweenPrecise(start, null, Date.parse('2026-11-22T12:05:09.000Z'))).toBe('2 hrs 5 min 9 sec');
  });

  it('freezes at the supplied end time and rejects invalid timestamps', () => {
    expect(durationBetweenPrecise('2026-11-22T10:00:00.000Z', '2026-11-22T10:00:12.000Z', Date.parse('2026-11-22T10:10:00.000Z'))).toBe('12 sec');
    expect(durationBetweenPrecise('invalid')).toBeNull();
  });
});

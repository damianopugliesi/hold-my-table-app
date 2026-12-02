/**
 * Assumed public API (task 01-03), `src/i18n/format.ts` (uses `Intl`, language from `i18n.language`):
 * - `formatTime(date: Date, timeZone: string): string` -> 24-hour "HH:mm" (zero padded, no
 *   AM/PM) in the given IANA time zone, e.g. 2026-12-15T13:05Z in Europe/Rome -> "14:05".
 * - `formatDate(date: Date, timeZone: string): string` -> long date (weekday not required, day,
 *   month name, year) in the ACTIVE language, in the given time zone.
 *   e.g. it: "16 dicembre 2026", en: "December 16, 2026".
 * - Language is changed through `setLanguage` from `./index`.
 */
import { formatDate, formatTime } from './format';
import { setLanguage } from './index';

afterEach(async () => {
  await setLanguage('it');
});

describe('formatTime', () => {
  it('formats winter time in Europe/Rome as HH:mm (UTC+1)', () => {
    expect(formatTime(new Date('2026-12-15T13:05:00Z'), 'Europe/Rome')).toBe('14:05');
  });

  it('formats summer time in Europe/Rome as HH:mm (UTC+2, DST)', () => {
    expect(formatTime(new Date('2026-07-01T10:05:00Z'), 'Europe/Rome')).toBe('12:05');
  });

  it('uses 24-hour clock, no AM/PM, in the afternoon', () => {
    const out = formatTime(new Date('2026-12-15T19:30:00Z'), 'Europe/Rome');
    expect(out).toBe('20:30');
    expect(out).not.toMatch(/AM|PM/i);
  });

  it('shows midnight as 00:30, never 24:30', () => {
    expect(formatTime(new Date('2026-12-15T23:30:00Z'), 'Europe/Rome')).toBe('00:30');
  });

  it('uses the given time zone, not the device one', () => {
    expect(formatTime(new Date('2026-12-15T13:05:00Z'), 'America/New_York')).toBe('08:05');
  });

  it('does not change with the UI language', async () => {
    await setLanguage('en');
    expect(formatTime(new Date('2026-12-15T19:30:00Z'), 'Europe/Rome')).toBe('20:30');
  });
});

describe('formatDate', () => {
  const instant = new Date('2026-12-15T23:30:00Z'); // 16 December 00:30 in Rome

  it('formats in Italian by default, in the restaurant time zone', () => {
    const out = formatDate(instant, 'Europe/Rome');
    expect(out).toMatch(/16/);
    expect(out.toLowerCase()).toContain('dicembre');
    expect(out).toContain('2026');
  });

  it('formats in English after setLanguage("en")', async () => {
    await setLanguage('en');
    const out = formatDate(instant, 'Europe/Rome');
    expect(out).toMatch(/16/);
    expect(out).toContain('December');
    expect(out).toContain('2026');
  });

  it('uses the given time zone for the calendar day', () => {
    expect(formatDate(instant, 'America/New_York')).toMatch(/15/);
  });
});

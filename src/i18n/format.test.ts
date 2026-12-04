/**
 * Assumed public API (task 01-03), `src/i18n/format.ts` (uses `Intl`, language from `i18n.language`):
 * - `formatTime(date: Date, timeZone: string): string` -> 24-hour "HH:mm" (zero padded, no
 *   AM/PM) in the given IANA time zone, e.g. 2026-12-15T13:05Z in Europe/Rome -> "14:05".
 * - `formatDate(date: Date, timeZone: string, now = new Date()): string` -> weekday, day and
 *   month name (year only when it differs from `now`'s year in that zone), in the ACTIVE language.
 *   e.g. it: "Giovedì 3 dicembre", en: "Thursday, December 3" (task 04-11).
 * - Language is changed through `setLanguage` from `./index`.
 */
import { formatDate, formatTime } from "./format";
import { setLanguage } from "./index";

afterEach(async () => {
  await setLanguage("it");
});

describe("formatTime", () => {
  it("formats winter time in Europe/Rome as HH:mm (UTC+1)", () => {
    expect(formatTime(new Date("2026-12-15T13:05:00Z"), "Europe/Rome")).toBe("14:05");
  });

  it("formats summer time in Europe/Rome as HH:mm (UTC+2, DST)", () => {
    expect(formatTime(new Date("2026-07-01T10:05:00Z"), "Europe/Rome")).toBe("12:05");
  });

  it("uses 24-hour clock, no AM/PM, in the afternoon", () => {
    const out = formatTime(new Date("2026-12-15T19:30:00Z"), "Europe/Rome");
    expect(out).toBe("20:30");
    expect(out).not.toMatch(/AM|PM/i);
  });

  it("shows midnight as 00:30, never 24:30", () => {
    expect(formatTime(new Date("2026-12-15T23:30:00Z"), "Europe/Rome")).toBe("00:30");
  });

  it("uses the given time zone, not the device one", () => {
    expect(formatTime(new Date("2026-12-15T13:05:00Z"), "America/New_York")).toBe("08:05");
  });

  it("does not change with the UI language", async () => {
    await setLanguage("en");
    expect(formatTime(new Date("2026-12-15T19:30:00Z"), "Europe/Rome")).toBe("20:30");
  });
});

describe("formatDate", () => {
  // Task 04-11: weekday first; year only when it differs from `now`'s year in the same zone.
  const NOW = new Date("2026-12-04T10:00:00Z");

  it("Italian: weekday, day, month, first letter upper case", () => {
    expect(formatDate(new Date("2026-12-03T12:00:00Z"), "Europe/Rome", NOW)).toBe(
      "Giovedì 3 dicembre",
    );
  });

  it("English: weekday, month day", async () => {
    await setLanguage("en");
    expect(formatDate(new Date("2026-12-03T12:00:00Z"), "Europe/Rome", NOW)).toBe(
      "Thursday, December 3",
    );
  });

  it("adds the year when it differs from the current year (Italian)", () => {
    expect(formatDate(new Date("2027-01-01T12:00:00Z"), "Europe/Rome", NOW)).toBe(
      "Venerdì 1 gennaio 2027",
    );
  });

  it("adds the year when it differs from the current year (English)", async () => {
    await setLanguage("en");
    expect(formatDate(new Date("2027-01-01T12:00:00Z"), "Europe/Rome", NOW)).toBe(
      "Friday, January 1, 2027",
    );
  });

  it("shows the year for a past year too", () => {
    expect(formatDate(new Date("2025-12-03T12:00:00Z"), "Europe/Rome", NOW)).toBe(
      "Mercoledì 3 dicembre 2025",
    );
  });

  it("takes the calendar day from the given zone, not UTC", () => {
    const instant = new Date("2026-12-03T23:30:00Z"); // 4 December 00:30 in Rome
    expect(formatDate(instant, "Europe/Rome", NOW)).toBe("Venerdì 4 dicembre");
    expect(formatDate(instant, "America/New_York", NOW)).toBe("Giovedì 3 dicembre");
  });

  it("compares the year in the zone: 31 December in New York is already 2027 in Rome", () => {
    const instant = new Date("2026-12-31T23:30:00Z"); // 1 Jan 2027 00:30 Rome, 31 Dec 18:30 NY
    const now = new Date("2026-12-31T23:30:00Z");
    expect(formatDate(instant, "Europe/Rome", now)).toBe("Venerdì 1 gennaio");
    expect(formatDate(instant, "America/New_York", now)).toBe("Giovedì 31 dicembre");
  });

  it("year of `now` is taken in the zone: now still 2026 in New York, date in 2027", () => {
    const now = new Date("2027-01-01T03:00:00Z"); // 31 Dec 2026 22:00 in New York
    expect(formatDate(new Date("2027-01-01T15:00:00Z"), "America/New_York", now)).toBe(
      "Venerdì 1 gennaio 2027",
    );
    expect(formatDate(new Date("2026-12-31T15:00:00Z"), "America/New_York", now)).toBe(
      "Giovedì 31 dicembre",
    );
  });

  it("defaults `now` to the current time", () => {
    const out = formatDate(new Date(), "Europe/Rome");
    expect(out).toMatch(/^\p{Lu}\p{L}+ \d{1,2} \p{L}+$/u);
  });
});

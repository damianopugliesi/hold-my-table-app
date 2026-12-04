# Task 04-11: Weekday in `formatDate`

- Chapter: 04-today
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (reviewer APPROVED, round 1)
- Source: user answer of 2026-12-04 (`docs/chapters/04-today-cloud-log.md`, User answers):
  extend `formatDate` with the weekday, as the Oggi and detail designs ("Martedì 1 dicembre").
- Design: `stitch_design/oggi_hold_my_table` (header "Martedì 1 dicembre"),
  `oggi_dettaglio_prenotazione` / mobile detail (date row)

## Goal

Every date shown by `formatDate` starts with the weekday, written as in the design.

## Format (lead decision, from the user's example)

- Italian: weekday, day, month, all long, first letter upper case: "Giovedì 3 dicembre".
- English: "Thursday, December 3" (Intl `en-US` order).
- Year: shown only when the date's year differs from the current year in the same time zone
  ("Venerdì 1 gennaio 2027"). Today's three users (Oggi header, detail, confirmation sheet) show
  today or near dates, so the year was noise there.
- Same time zone rule as now (restaurant time zone).

## Files to create or change

Source (1):
- `src/i18n/format.ts`: `formatDate(date, timeZone, now = new Date())`.

Callers (`TodayScreen.tsx`, `ReservationDetail.tsx`, `ActionConfirmSheet.tsx`) keep the same
call; change them only if a test shows a wrong result.

Not counted: `src/i18n/format.test.ts` (IT and EN, same year, other year, a date near midnight
UTC that is another day in `Europe/Rome`), and the Oggi / detail / confirmation tests that read
the date: test-engineer updates them as a legitimate contract change (by role and testID, never
by layout).

## Acceptance criteria

1. Italian output starts with an upper-case weekday; English with the weekday name.
2. Year only for another year, computed in the given time zone.
3. Oggi header, detail date and confirmation summary show the weekday (web check at 375 and
   1280 px, light, screenshots listed).
4. Lint, typecheck, `npm test`, Playwright green.

## Backend check

None (no API change).

## Dependencies

04-10c (avoids touching `ReservationDetail.tsx` and `TodayScreen.tsx` tests while they move).

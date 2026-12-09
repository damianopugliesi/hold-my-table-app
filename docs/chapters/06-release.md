# Chapter 06: End-to-end and release

- Due date: 2026-12-12
- Branch: `chapter/06-release`
- Phase: 1

## Scope

- Playwright journey: sign up → verify (Mailpit) → set up → publish → phone reservation →
  appears in Oggi → confirm / seat / complete.
- Devops: production deployment at `https://holdmytable.devarchitect.it`
  (`docs/tasks/devops-web-hosting.md`).
- Smoke check on a phone browser and a desktop browser; set up the real restaurant.

## Blocked by

- Chapter 05b (fixes before release, added 2026-12-09 at the user's request).
- Nothing. Spec Q1 resolved 2026-12-03: the guest booking page (`hold-my-table-reservation-page`)
  runs on the same VPS at `book.holdmytable.devarchitect.it`; the reverse proxy must also serve
  that subdomain and the backend `MANAGE_BASE_URL` must point at it.

## Definition of done

- Common DoD of chapter 01.
- The journey passes on Chromium, WebKit (iPhone profile) and Firefox against the local backend.
- Production: HTTPS, fallback to the app on every route, CSP; app and API on one origin.
- Cookie session (ADR 001) verified on a real Safari iOS and a desktop Chrome.
- The real restaurant is configured and published; phase 2 order reviewed.

## Carried from chapter 01

- `e2e/smoke.spec.ts` focus check (01-07 review): the `box-shadow` branch can pass on a static
  shadow; compare focused vs unfocused styles (or drop that branch), check the outline colour
  against the background, and add the same Tab/focus loop for the tab bar at 375 px (today it
  was checked by hand only).

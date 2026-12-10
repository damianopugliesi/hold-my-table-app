# Go-live plan: manager app, backend and booking page (2026-12-12)

- Written: 2026-12-10, by the lead, for chapter 06 (release).
- Goal: by Saturday 2026-12-12 the restaurant runs on HoldMyTable in production, and `www.twotaste.it` books the
  omakase counter through the public API.
- Backend runbook (VPS layout, compose file, Caddy block, deploy, rollback, backups):
  `../hold-my-table-backend/docs/deploy.md` §6, on the backend branch `docs/vps-release-runbook`. This plan points to
  it instead of repeating it.
- TwoTaste side: `../../TwoTaste/twotaste-webiste/docs/holdmytable-integration.md`.

## What goes live

| Component | Version | URL |
|---|---|---|
| Backend | `ghcr.io/damianopugliesi/hold-my-table-backend:9c35105050f41b59efd4edc55802cbdb78bb100c` (`main`, chapters 01–03; Release workflow green) | `https://holdmytable.devarchitect.it/api/…` |
| Manager app (web) | `main` `105b7132f6e08f379e7ae9956ba837948016838b` (chapter 05b merged), static export | `https://holdmytable.devarchitect.it/` |
| Booking and manage page | `main` `6b29b3b83e6b92d1c36ccb85211c3a636094cc9c` | `https://book.holdmytable.devarchitect.it/` |
| TwoTaste booking form | its chapter 5, through the Caddy proxy with an `sk_live_` key | `https://www.twotaste.it/#prenota` |

Checked on 2026-12-10 against the local backend at that commit:
- the app journey: counter booking, shift and table edit, confirm and reject with the e-mail switch off, arrived;
- the public counter flow with a secret key;
- `npx expo export --platform web` builds (`dist/` of about 9 MB, `index.html` and `_expo/`).

The same-origin API call of the exported build can only be checked on the VPS (Phase 3).

## Phase 0: owner inputs (blockers, before anything is deployed)

| # | Input | Needed by | Notes |
|---|---|---|---|
| 0.1 | DNS `A` records `holdmytable.devarchitect.it` and `book.holdmytable.devarchitect.it` → VPS | Caddy certificates | must resolve before Caddy loads the blocks |
| 0.2 | SMTP relay: host, port, user, password | backend `MAIL_*` | without it sign-up cannot verify the e-mail and guests get nothing |
| 0.3 | Sender address on a domain you control, with SPF, DKIM and DMARC | `MAIL_FROM_ADDRESS` | e.g. `no-reply@devarchitect.it`; the default `holdmytable.app` is not ours |
| 0.4 | Cloudflare Turnstile widget for `book.holdmytable.devarchitect.it`: site key and secret | backend `TURNSTILE_SECRET`, booking page `PUBLIC_TURNSTILE_SITE_KEY` | required: the backend refuses to start without the secret, and test keys are rejected in production |
| 0.5 | Sentry DSN for the booking page | `PUBLIC_SENTRY_DSN` | **required** by the booking page build when `PUBLIC_ENV=production`; a free Sentry project is enough. Backend and app: optional |
| 0.6 | Privacy notice URL | backend `PRIVACY_POLICY_URL` | shown on the booking page; required at start-up (`TODO(owner)`: which page) |
| 0.7 | GHCR token with `read:packages` only | `docker login ghcr.io` on the VPS | typed on the VPS, never saved in a file |
| 0.8 | Secrets generated on a trusted machine | `backend.env` | JWT key pair, `MANAGE_TOKEN_KEY`, the `pf_live_` key and its SHA-256 (backend `docs/deploy.md` §2) |

## Phase 1: VPS preparation (owner, about 30 minutes)

1. Firewall: only `22`, `80` and `443` open.
2. Create the folders and files of backend `deploy.md` §6.2 (`/opt/holdmytable`, `/srv/holdmytable/{app,book}`):
   - `backend.env` and `postgres.env` with `chmod 600`;
   - the values from Phase 0.
3. Mount `/srv/holdmytable` read-only in the Caddy container. Add `sites/holdmytable.caddy` (§6.3) and its `import`
   line. Validate, then reload:
   ```bash
   cd /opt/caddy && docker compose run --rm caddy caddy validate --config /etc/caddy/Caddyfile
   ```
4. Log in to GHCR (§6.4 step 1).

## Phase 2: backend (owner, about 15 minutes)

1. Take a backup: none is needed, the database is new.
2. Start PostgreSQL and the backend at the SHA above (§6.4 step 3). Flyway creates the schema (V1–V14).
3. Run the checks of §6.5:
   - readiness `UP`;
   - `/actuator/health` gives `404` from the internet;
   - `/api/v1/public/restaurants/x` gives `401`.
4. Install the nightly backup cron (§6.6) the same day, not "later".

## Phase 3: manager app (lead builds, owner uploads, about 15 minutes)

1. Build on the Mac from a clean `main` at the commit above. `EXPO_PUBLIC_API_BASE_URL` must **not** be set: the
   build then calls its own origin, as required by ADR 001.
   ```bash
   git switch main && git pull && npm ci && npx expo export --platform web --output-dir dist
   ```
2. Upload it as a new release, then switch `current`:
   ```bash
   rsync -a dist/ <vps>:/srv/holdmytable/app/releases/105b713/
   ```
   ```bash
   ssh <vps> 'ln -sfn /srv/holdmytable/app/releases/105b713 /srv/holdmytable/app/current'
   ```
3. Check in Chrome (desktop) and Safari (iPhone):
   - `https://holdmytable.devarchitect.it/` opens the login;
   - a direct load of `/settings/hours` serves the app (the SPA fallback);
   - the network tab shows API calls to the same origin.
4. Content Security Policy: not set on Saturday. It is a follow-up of `docs/tasks/devops-web-hosting.md`
   (requirement 5); the Caddy block sends the other security headers.

**Rollback**: point `current` back at the previous release folder.

## Phase 4: booking and manage page (its repository, about 30 minutes)

This page is needed on Saturday even though TwoTaste has its own form. Every guest e-mail links to it (`manageUrl`,
`/r/{token}`), and guests use it to see, change or cancel a booking.

1. Production build with:
   - `PUBLIC_ENV=production`;
   - `PUBLIC_API_BASE_URL=https://holdmytable.devarchitect.it`;
   - `PUBLIC_PLATFORM_KEY=` the `pf_live_` key of 0.8;
   - the Turnstile site key (0.4), the Sentry DSN (0.5);
   - `PUBLIC_LOGO_ORIGIN=https://holdmytable.devarchitect.it`.
2. **Open point for that repository:** its `public/_redirects` and `_headers` are written for Cloudflare Pages. The
   `book.` Caddy block must reproduce them (rewrites `/{slug}` → `/book/`, `/en/{slug}`, `/r/{token}`, and the CSP).
   Its devops translates them and tests a direct load of `/{slug}` and `/r/{token}`. This is the riskiest piece of the
   plan: start it first.
3. Upload to `/srv/holdmytable/book/releases/6b29b3b` and switch `current` (as in Phase 3).

## Phase 5: smoke test in production (owner with the lead, about 30 minutes)

1. **Sign-up of the real owner account** in the app. The verify e-mail arrives: check that it is not in spam, on
   Gmail and on the restaurant's own mailbox. The link opens the app.
2. **Session (ADR 001):**
   - log in, reload, the session is kept;
   - log out, it ends;
   - do this on Safari iOS and desktop Chrome (chapter 06 DoD).
3. **Trusted proxy:** the `auth.refresh_token` query of §6.5 shows your public IP.
4. **Set up the real restaurant** (spec, first real restaurant):
   - profile;
   - areas, tables and the "Bancone" counter (seats, max per party);
   - shifts: dinner ROLLING, Omakase FIXED with its seatings;
   - confirmation mode;
   - publish. Write down the slug.
5. **Phone booking** on the counter from the app, then cancel it with "Avvisa l'ospite" off.
6. **Secret key for TwoTaste**: the command in the TwoTaste integration doc. The key goes straight into the Caddy
   environment (`HMT_API_KEY`), with `HMT_SLUG` and `HMT_API_ORIGIN`.

## Phase 6: TwoTaste (its repository and the owner)

- Its chapter 5 builds the form on the same-origin proxy (integration doc).
- After its deploy, one real counter booking from `www.twotaste.it`:
  - it appears in "Oggi" as "In attesa" on the Bancone, in the Omakase shift;
  - confirm it: the guest e-mail arrives;
  - its manage link opens `book.holdmytable.devarchitect.it/r/…`;
  - cancel it.

## Order and timing

| When | What |
|---|---|
| Today, 10 Dec | Phase 0 inputs; Phase 1; Phase 2; Phase 3 (the app is live for the owner to set up the restaurant) |
| Today / 11 Dec | Phase 4 (booking page Caddy rewrites); Phase 5 |
| 11 Dec | TwoTaste chapter 5 and its deploy; secret key; Phase 6 |
| 12 Dec, morning | One more end-to-end booking from TwoTaste; check the backup file of the night exists |

The manager app is usable as soon as Phase 3 is done. TwoTaste bookings need Phases 2, 5.4 and 6. Guest manage links
need Phase 4.

## Rollback summary

| Component | How |
|---|---|
| Backend | the previous image SHA (§6.4); restore the pre-deploy dump only if a migration changed data |
| App, booking page | point `current` at the previous release folder |
| TwoTaste booking | turn off `booking.enabled` (phone and e-mail fallback text) |
| A leaked key | create a new `sk_` key, update the Caddy env, revoke the old one (`DELETE /manager/api-keys/{id}`) |

## Risks

- **Booking page rewrites on Caddy** (Phase 4.2): never run outside Cloudflare Pages. If it slips, guests still book
  and get e-mails, but the manage link in them does not open: change and cancel go by phone until it is fixed.
- **E-mail deliverability**: without SPF and DKIM, verify and guest e-mails land in spam. Test on Gmail before
  Saturday.
- **The app was checked against the local backend only**, at 800 px in Chrome. Safari iOS and the production origin
  are checked for the first time in Phase 3 and 5.
- **No CSP on the app on Saturday** (accepted for go-live, follow-up below).
- **No captcha on the TwoTaste proxy**: mitigated by manual confirmation and the form honeypot (integration doc).

## After go-live (follow-ups)

- Chapter 06 leftovers:
  - the Playwright production journey;
  - the app CSP;
  - the `e2e/smoke.spec.ts` focus check carried from chapter 01.
- Chapter 07, app follow-ups of the backend chapters 01–03:
  - contract sync;
  - manager availability and `shiftId`, removing the BD-11 workaround;
  - reservation history;
  - the "da riassegnare" flag;
  - `null` on emptied fields;
  - `TABLE_LABEL_TAKEN` on the label field;
  - close BD-02 … BD-13 in `docs/notes/backend-defects.md`.
- "Widget e sito" screen (spec 13d): create, list, rotate and revoke API keys from the app.
- Backend:
  - BD-14 (deleting a table with history: generic `409`);
  - optional captcha verification for one `sk_` key (TwoTaste spam, if it appears);
  - the `NVD_API_KEY` dependency scan;
  - an off-VPS copy of the backups.

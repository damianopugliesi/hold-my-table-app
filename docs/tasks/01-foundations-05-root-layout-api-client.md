# Task 01-05: root layout, providers and API client wiring

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: done (2026-12-02, reviewer approved)
- Sources: `docs/architecture.md` (Route tree, Server state, Auth and token storage,
  Infrastructure), `docs/adr/001-web-session-token-storage.md`, `docs/tasks/devops-fonts-icons.md`

## Goal

Wire the root layout with fonts, theme, i18n and TanStack Query providers, and create the
`openapi-fetch` client configured for the web (base URL, `X-Client: web`,
`credentials: 'include'`), without auth middleware.

## Files to create or change

- `app/_layout.tsx` (font loading with launch state, ThemeProvider, i18n, QueryClientProvider)
- `app/+not-found.tsx`
- `src/features/auth/apiClient.ts` (`createClient<paths>` from `src/api/schema.d.ts`,
  base URL as decided in 01-01, default headers; extension point for the chapter 02 middleware)
- `src/features/auth/queryClient.ts` (QueryClient defaults: refetch on focus, no cache
  persistence)
- `src/components/PlaceholderScreen.tsx` (title from i18n, used by every route placeholder)

`app/_layout.tsx` currently is the 01-01 placeholder (`<Slot/>`): replace it entirely.

Fonts (01-02 review): load each weight file under the family names used in
`src/theme/tokens.ts` (`Alata_400Regular`, `InstrumentSans_400Regular`, `InstrumentSans_500Medium`,
`InstrumentSans_600SemiBold`, `SplineSansMono_500Medium`, `SplineSansMono_600SemiBold`). Tokens
also set `fontWeight`: check on web that `PlaceholderScreen` text is not synthetically
double-bolded; if it is, report it (do not change `tokens.ts` in this task).

### Base URL rule (from 01-01, `docs/architecture.md` Infrastructure)

`EXPO_PUBLIC_API_BASE_URL` if set → `http://localhost:8080` when `__DEV__` →
`window.location.origin`. Two constraints from the 01-01 review:

- Read the variable as the literal expression `process.env.EXPO_PUBLIC_API_BASE_URL`: Expo
  inlines it at build time, dynamic access (`process.env[name]`, destructuring) does not work.
- It must not be set for the production web export: it would silently override the
  same-origin rule. Native has no `window.location`; guard the last fallback (native is out of
  v1 scope, but the code must not crash on import).

## Endpoints used

- `GET /api/v1/manager/me` (`getMe`): only as the sample request in the client test, through
  MSW; no screen calls it in this chapter.

## Acceptance criteria

- A request made with the client goes to the configured base URL, carries `X-Client: web` and
  is sent with credentials (verified with an MSW handler).
- No `Authorization` header and no token handling yet.
- The app renders nothing but the launch state until the fonts are loaded.
- An unknown URL shows `+not-found` with an i18n text and a link to `/`. Reword
  `common:notFound.home` (now "Torna alla home") to name the Oggi screen, e.g. "Vai a Oggi" /
  "Go to Today" (01-03 review).
- The QueryClient has no persister (no browser storage).
- `PlaceholderScreen` renders the given i18n title using theme tokens.
- No direct `fetch` anywhere outside the generated client.
- Lint, typecheck and tests green.

## Out of scope

- Session bootstrap, refresh, guards, 401 handling (chapter 02).
- Query hooks for any feature.

## Dependencies

01-01, 01-02, 01-03.

# Task 01-05: root layout, providers and API client wiring

- Chapter: 01-foundations
- Owner: test-engineer (tests first), then frontend-dev
- Status: approved (2026-12-02)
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

## Endpoints used

- `GET /api/v1/manager/me` (`getMe`): only as the sample request in the client test, through
  MSW; no screen calls it in this chapter.

## Acceptance criteria

- A request made with the client goes to the configured base URL, carries `X-Client: web` and
  is sent with credentials (verified with an MSW handler).
- No `Authorization` header and no token handling yet.
- The app renders nothing but the launch state until the fonts are loaded.
- An unknown URL shows `+not-found` with an i18n text and a link to `/`.
- The QueryClient has no persister (no browser storage).
- `PlaceholderScreen` renders the given i18n title using theme tokens.
- No direct `fetch` anywhere outside the generated client.
- Lint, typecheck and tests green.

## Out of scope

- Session bootstrap, refresh, guards, 401 handling (chapter 02).
- Query hooks for any feature.

## Dependencies

01-01, 01-02, 01-03.

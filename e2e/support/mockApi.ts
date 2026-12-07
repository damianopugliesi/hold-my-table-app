/**
 * Task 02-04: fake of the manager auth API for Playwright (ADR 001, ADR 002).
 *
 * `installMockApi(context, options)` registers ONE `context.route` for everything on
 * `http://localhost:8080` (the API base URL the app uses in dev), so two pages of the same
 * context share it and nothing reaches the real backend that may be running on that port.
 *
 * Contract:
 *  - CORS: app (http://localhost:5173) and API (http://localhost:8080) are different origins.
 *    Every answer carries `Access-Control-Allow-Origin: http://localhost:5173`,
 *    `Access-Control-Allow-Credentials: true` and (preflight) the allowed headers/methods.
 *    OPTIONS requests are answered 204.
 *  - `POST /api/v1/manager/auth/refresh` (header `X-Client: web` required, else 400 and a
 *    violation is recorded): reads the `refresh_token` cookie.
 *      * valid, unused token  -> 200 `{ accessToken, tokenType: 'Bearer', expiresIn }` and a
 *        NEW token in `Set-Cookie: refresh_token=...; HttpOnly; Secure; SameSite=Strict;
 *        Path=/api/v1/manager`. The old token becomes "used" (single use).
 *      * already used token   -> 401 problem+json `code: 'TOKEN_REUSED'`, the whole family is
 *        revoked (every token of that family now answers TOKEN_REUSED / UNAUTHORIZED), and
 *        `reusedAnswers` is incremented.
 *      * missing or unknown cookie -> 401 `code: 'UNAUTHORIZED'`.
 *  - `POST /api/v1/manager/auth/login` with `{ email, password }`: the fixed credentials
 *    `MOCK_EMAIL` / `MOCK_PASSWORD` -> 200 like refresh (new family); anything else -> 401
 *    `INVALID_CREDENTIALS`.
 *  - `POST /api/v1/manager/auth/register` (task 02-06): always 201 `{ message }`; the JSON body is
 *    recorded in `registerBodies`. A password equal to `MOCK_WEAK_PASSWORD` is answered 400
 *    `VALIDATION_ERROR` with `errors: [{ field: 'password', message: MOCK_WEAK_PASSWORD_MESSAGE }]`
 *    and is not recorded as success.
 *  - `POST /api/v1/manager/auth/verify-email/resend` (task 02-06): always 202 `{ message }`; the
 *    JSON body is recorded in `resendBodies`.
 *  - `POST /api/v1/manager/auth/logout`: revokes the family, expires the cookie, 204. The cookie
 *    is removed from the context's jar BEFORE the answer (like a real server's Set-Cookie, see
 *    `commitCookie`), so a refresh sent right after finds none. `logoutCalls` counts every POST.
 *  - `GET /api/v1/manager/me` (task 02-08, the shell reads it): 200 `MeResponse` with
 *    `email: MOCK_EMAIL` and `emailVerified` from the options (default true). A request without
 *    `Authorization: Bearer ...` is answered 401 UNAUTHORIZED and recorded in `violations`.
 *  - `GET /api/v1/manager/restaurant/onboarding` (task 03-04, the shell reads it for the Onboarding
 *    tab and the redirect from `/`): 200 `OnboardingResponse`. By default the restaurant is
 *    PUBLISHED and complete, so every existing test sees no redirect and no extra tab; pass
 *    `published: false` for an unpublished one (profile and emailVerified done, no table, no shift,
 *    `missingSteps: ['hasTable', 'hasShift']`). `POST /restaurant/publish` answers the published
 *    body and flips the state for the next reads (only when the checklist is complete, else 422
 *    `ONBOARDING_INCOMPLETE`). `GET /areas` and `GET /tables` answer `[]` (the floor screen of
 *    task 03-06 reads them, `session.spec.ts` opens `/layout`). Both `GET /me` and the checklist
 *    need a Bearer token like `/me`. `/me` now has ONE OWNER membership (`MOCK_RESTAURANT_NAME`).
 *  - `POST /areas` (task 03-13, the area sheet of /layout): 201 `AreaView` built from the body
 *    (`AreaResponse` in docs/api-contract/openapi.yaml: id, name, kind, bookableOnline, sortOrder,
 *    version; defaults `bookableOnline: true`, `sortOrder: 0`, `version: 0`). Every call is
 *    counted in `areaCreateCalls`. After a create, `GET /areas` returns the created areas (so a
 *    refetch shows them); before any create it stays `[]`, so existing specs are unchanged.
 *  - `GET` and `PUT /restaurant/booking-settings` (task 03-13, the Regole screen reads and saves
 *    them; the contract has PUT, no PATCH): `BookingSettingsResponse` with `confirmationMode:
 *    'AUTO'` and the other required fields at fixed values. PUT stores the sent
 *    `confirmationMode`, bumps `version` and answers the new body. Both need a Bearer token.
 *  - `GET /dashboard/today` (task 04-03, Oggi): 200 `DashboardResponse` with `date` = today (UTC
 *    date of the test machine), `timezone` `Europe/Rome`, `generatedAt` = the time of the call and,
 *    by default, ONE empty shift (`Cena`, 19:00-21:30, no items), so every existing spec that
 *    opens `/` stays green. Pass `dashboard: { shifts }` to serve other groups: each entry is a
 *    `MockDashboardShift` (a `DashboardResponse` shift whose `reservations`, `covers`, `pending`
 *    and `seated` default to the values derived from `items`; `shiftId: null` is "Fuori turno").
 *    `dashboard.timezone` overrides the zone. Needs a Bearer token like `/me`. Every answered call
 *    is counted in `dashboardCalls`. `mockReservation(overrides)` builds an item; give it a start
 *    far from now (e.g. 2099) so it is never "late".
 *  - `GET /reservations?q=` (task 04-04, the detail view of `/reservations/<code>` after a reload
 *    or from a shared link): 200 `ReservationPage` (`{ items }`, no `nextCursor`) with the items of
 *    the option `reservations` whose code, guest name, e-mail or phone contains `q`
 *    (case-insensitive, contract `listManagerReservations`); no `q` lists them all. Default for
 *    `reservations`: every item of the `dashboard` shifts, so Oggi and the detail agree. Needs a
 *    Bearer token. The `q` of every answered call is recorded in `reservationSearchQueries`
 *    (so a test can prove that opening from Oggi makes none and a reload makes one).
 *  - `GET /restaurant` (task 04-04, the time zone of the detail on a direct load): 200
 *    `ManagerRestaurantResponse` (`name` `MOCK_RESTAURANT_NAME`, `timezone` = `dashboard.timezone`,
 *    default `Europe/Rome`). Counted in `restaurantCalls`. Needs a Bearer token.
 *  - `POST /reservations/{id}/{action}` (task 04-05, the actions of the detail): applies the
 *    `applyReservationAction` table of the contract to the mock items (`confirm` PENDING ->
 *    CONFIRMED, `reject` PENDING -> REJECTED, `seat` CONFIRMED or NO_SHOW -> SEATED, `unseat`
 *    SEATED -> CONFIRMED, `complete` SEATED -> COMPLETED, `no-show` CONFIRMED -> NO_SHOW, `cancel`
 *    PENDING or CONFIRMED -> CANCELLED_BY_RESTAURANT) and answers 200 with the item (`version`
 *    + 1). The new status is kept: later `GET /dashboard/today` and `GET /reservations?q=` serve
 *    it (the counters `pending` and `seated` that a shift does not give explicitly are derived
 *    from the current statuses; explicit ones are moved by the same difference). A forbidden
 *    transition is `409 INVALID_STATE_TRANSITION` and changes nothing (so is `no-show` before
 *    `startAt` + 15 min, like the backend: use a past `startAt` for a reservation that gets it); an unknown id or action is
 *    `404 NOT_FOUND`; a `reason` over 500 characters is `400 VALIDATION_ERROR` with
 *    `errors: [{ field: 'reason', message }]`. Needs a Bearer token. EVERY request (accepted or
 *    refused, whatever the answer) is recorded in `reservationActionCalls` as `{ id, action, body }`
 *    (`body` undefined when there is none), so a test can check what the app sent.
 *  - `GET /areas` and `GET /tables` serve the option `floor` (`{ areas, tables }`) in addition to the
 *    areas created with `POST /areas`; default `[]`, so existing specs are unchanged. `MOCK_AREA`
 *    ("Sala") and `MOCK_TABLE` ("T1", the table of `mockReservation`) are ready-made entries:
 *    `floor: { areas: [MOCK_AREA], tables: [MOCK_TABLE] }` makes a row show "T1 · Sala".
 *  - `GET` and `POST /shifts` (task 04-08, the Orari screen): `GET` lists the created shifts (empty
 *    before any create, so existing specs are unchanged); `POST` answers 201 `ShiftResponse` built
 *    from the body (`ShiftResponse` in docs/api-contract/openapi.yaml; `version: 0`), except for a
 *    `dayOfWeek` listed in the option `shiftOverlapDays`, which answers `409 SHIFT_OVERLAP` and
 *    creates nothing (a partial failure when several days are saved at once). Every POST is
 *    counted in `shiftCreateCalls`. Both need a Bearer token.
 *  - `GET /shifts` also serves the option `shifts` (`ShiftResponse` entries), default one ROLLING
 *    dinner (19:00 to 21:30 every 30 minutes, every day of the week, all areas) so the new
 *    reservation form has slots (task 05-04); `shifts: []` is "no shift". Created shifts come after.
 *  - `POST /reservations` (task 05-04, `createManagerReservation`): 201 `ReservationItem` built
 *    from the body (`MANAGER`; `CONFIRMED`, `SEATED` for a walk-in; code `N3W001`, `N3W002`, ...;
 *    a walk-in starts now; 90 minutes long; the chosen table, else `MOCK_TABLE`), added to the first
 *    `dashboard` shift and to the `GET /reservations?q=` search, so Oggi and the detail agree. Every
 *    body is recorded in `reservationCreateBodies`. Needs a Bearer token. The option
 *    `createRefusals` answers the n-th request with a `409` / `422` problem (task 05-05, see
 *    `MockCreateRefusal`); a `422` is skipped when the body has `force: true`.
 *  - Any other request to the API origin is answered 501 and recorded in `unhandled`
 *    ("METHOD url"). The fixture in ./fixtures.ts fails the test if `unhandled` or
 *    `violations` is not empty, so an endpoint the app starts calling is never silently
 *    ignored.
 *  - Any request to an origin that is neither the app (`APP_ORIGIN`) nor the API (`API_ORIGIN`)
 *    is ABORTED and recorded in `externalRequests` ("METHOD url"): it protects the tests when
 *    `EXPO_PUBLIC_API_BASE_URL` points to a real backend or the app loads something from the
 *    internet. The fixture fails the test if `externalRequests` is not empty. The catch-all is
 *    registered before the API route, so the API route (registered later) wins on its origin.
 *  - `refreshCalls` counts every POST to refresh in this test (per `installMockApi` call).
 *  - `refreshDelayMs` (default 150) delays each refresh answer so simultaneous reloads really
 *    overlap.
 */
import type { BrowserContext, Route } from "@playwright/test";

export const API_ORIGIN = "http://localhost:8080";
export const APP_ORIGIN = "http://localhost:5173";
export const API_PREFIX = "/api/v1/manager";
export const MOCK_EMAIL = "manager@example.test";
export const MOCK_PASSWORD = "correct horse battery staple";
export const MOCK_WEAK_PASSWORD = "weak";
export const MOCK_RESTAURANT_ID = "22222222-2222-4222-8222-222222222222";
export const MOCK_RESTAURANT_NAME = "Trattoria Mock";
export const MOCK_WEAK_PASSWORD_MESSAGE = "password is too weak";

/** A reservation as `GET /dashboard/today` returns it (`ReservationItem` of the contract). */
export type MockReservation = {
  id: string;
  code: string;
  status: string;
  source: string;
  partySize: number;
  startAt: string;
  endAt: string;
  guest: { fullName: string; email: string; phone: string };
  tables: { id: string; label: string }[];
  guestNotes: string | null;
  internalNotes: string | null;
  version: number;
};

/** One call recorded by `POST /reservations/{id}/{action}`. */
export type MockActionCall = {
  id: string;
  action: string;
  body: { reason?: string | null; notifyGuest?: boolean | null } | undefined;
};

/** `applyReservationAction` of the contract: action -> statuses it may start from, status it leads to. */
const ACTION_TABLE: Record<string, { from: string[]; to: string }> = {
  confirm: { from: ["PENDING"], to: "CONFIRMED" },
  reject: { from: ["PENDING"], to: "REJECTED" },
  seat: { from: ["CONFIRMED", "NO_SHOW"], to: "SEATED" },
  unseat: { from: ["SEATED"], to: "CONFIRMED" },
  complete: { from: ["SEATED"], to: "COMPLETED" },
  "no-show": { from: ["CONFIRMED"], to: "NO_SHOW" },
  cancel: { from: ["PENDING", "CONFIRMED"], to: "CANCELLED_BY_RESTAURANT" },
};

/** A dashboard shift; the four counters default to what `items` add up to. */
export type MockDashboardShift = {
  shiftId: string | null;
  name: string | null;
  areaId?: string | null;
  start: string | null;
  lastSeating: string | null;
  items: MockReservation[];
  reservations?: number;
  covers?: number;
  pending?: number;
  seated?: number;
};

/** An area as `GET /areas` returns it (`AreaResponse`): "Sala", indoor. */
export const MOCK_AREA = {
  id: "aaaaaaaa-0000-4000-8000-000000000001",
  name: "Sala",
  kind: "INDOOR",
  bookableOnline: true,
  sortOrder: 0,
  version: 1,
};

/** A table as `GET /tables` returns it (`TableResponse`): "T1" in `MOCK_AREA`, the table of `mockReservation`. */
export const MOCK_TABLE = {
  id: "bbbbbbbb-0000-4000-8000-000000000001",
  areaId: MOCK_AREA.id,
  label: "T1",
  kind: "TABLE",
  shared: false,
  minSeats: 2,
  maxSeats: 4,
  maxPartySize: null,
  active: true,
  sortOrder: 0,
  version: 1,
};

/** `GET /shifts` default: one ROLLING dinner every day of the week (ISO 1-7), all areas. */
const DEFAULT_SHIFTS = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
  id: `cccccccc-0000-4000-8000-0000000000d${dayOfWeek}`,
  areaId: null,
  name: "Cena",
  dayOfWeek,
  start: "19:00",
  lastSeating: "21:30",
  crossesMidnight: false,
  seatingMode: "ROLLING",
  slotInterval: 30,
  seatings: [],
  durationMin: 90,
  maxCovers: 40,
  active: true,
  version: 1,
}));

/** A `CONFIRMED` reservation of 2 at 17:00Z on 2099-06-01 (never late), overridable. */
export function mockReservation(overrides: Partial<MockReservation> = {}): MockReservation {
  return {
    id: "eeeeeeee-0000-4000-8000-000000000001",
    code: "K7MPQ2",
    status: "CONFIRMED",
    source: "WIDGET",
    partySize: 2,
    startAt: "2099-06-01T17:00:00Z",
    endAt: "2099-06-01T18:30:00Z",
    guest: { fullName: "Mario Bianchi", email: "mario@example.test", phone: "+390212345678" },
    tables: [{ id: "bbbbbbbb-0000-4000-8000-000000000001", label: "T1" }],
    guestNotes: null,
    internalNotes: null,
    version: 1,
    ...overrides,
  };
}

/**
 * One answer of `POST /reservations` that refuses the request (task 05-05); `null` accepts it.
 * Backend rules (E8-7): a `422` is a business rule that `force: true` lifts, so it is applied only
 * when the body has no `force: true`; a `409` is the physical constraint and always applies.
 */
export type MockCreateRefusal = {
  status: 409 | 422;
  code: string;
  /** Problem body extras, e.g. `{ minPartySize: 1, maxPartySize: 8 }`. */
  extras?: Record<string, unknown>;
} | null;

export type MockApiOptions = {
  /**
   * `POST /reservations`: the n-th request is answered with the n-th entry (see `MockCreateRefusal`);
   * requests past the end are created (201). Every body is recorded either way.
   */
  createRefusals?: MockCreateRefusal[];
  /** `POST /shifts`: days of the week (1 = Monday) answered `409 SHIFT_OVERLAP`. */
  shiftOverlapDays?: number[];
  /** `GET /dashboard/today`: groups to serve (default: one empty shift) and the time zone. */
  dashboard?: { shifts?: MockDashboardShift[]; timezone?: string };
  /** `GET /reservations?q=`: the items it searches (default: the items of the dashboard shifts). */
  reservations?: MockReservation[];
  /** `GET /shifts`: the shifts served before the ones created (default: one ROLLING dinner every day). */
  shifts?: Record<string, unknown>[];
  /** `GET /areas` and `GET /tables`: entries served before the ones created (default none). */
  floor?: { areas?: Record<string, unknown>[]; tables?: Record<string, unknown>[] };
  /** Start with a valid refresh cookie in the context (a user who signed in earlier). */
  signedIn?: boolean;
  /** Seconds in `expiresIn` of every access token. Default 900. */
  expiresIn?: number;
  refreshDelayMs?: number;
  /** `emailVerified` of `GET /me`. Default true. */
  emailVerified?: boolean;
  /**
   * `published` of `GET /restaurant/onboarding`. Default true (complete and published: no redirect
   * to /onboarding, no Onboarding tab). False: profile and e-mail done, no table, no shift.
   */
  published?: boolean;
  /**
   * `Secure` attribute of the refresh cookie. Default true (production is https). The fixture
   * passes false on WebKit (webkit and iphone projects): WebKit never sends Secure cookies to
   * http://localhost, so the session would be lost there. HttpOnly, SameSite=Strict and the
   * path stay the same everywhere.
   */
  secureCookie?: boolean;
  /**
   * Read the refresh cookie from the context's cookie jar instead of the request's Cookie header.
   * Playwright WebKit does not expose the Cookie header of intercepted requests (verified: a real
   * server receives the cookie, a `route` handler sees none), so on WebKit the header is always
   * empty. The jar holds what the browser would send, because the mock commits every rotation to
   * it before answering.
   */
  cookieFromJar?: boolean;
};

export type MockApi = {
  /** POST /auth/refresh calls seen in this test, whatever the outcome. */
  readonly refreshCalls: number;
  /** How many times the mock answered 401 TOKEN_REUSED. Must stay 0 in healthy flows. */
  readonly reusedAnswers: number;
  /** Every access token handed out, to prove none ends up in browser storage. */
  readonly issuedAccessTokens: readonly string[];
  /** POST /auth/logout calls seen in this test. */
  readonly logoutCalls: number;
  /** GET /me calls answered 200. */
  readonly meCalls: number;
  /** GET /restaurant/onboarding calls answered 200. */
  readonly onboardingCalls: number;
  /** POST /restaurant/publish calls seen in this test. */
  readonly publishCalls: number;
  /** POST /areas calls seen in this test. */
  readonly areaCreateCalls: number;
  /** POST /shifts calls seen in this test, refused ones included. */
  readonly shiftCreateCalls: number;
  /** GET /dashboard/today calls answered 200. */
  readonly dashboardCalls: number;
  /** `q` of every GET /reservations answered 200, in order (empty string when absent). */
  readonly reservationSearchQueries: readonly string[];
  /** GET /restaurant calls answered 200. */
  readonly restaurantCalls: number;
  /** JSON body of every POST /reservations received, in order. */
  readonly reservationCreateBodies: readonly Record<string, unknown>[];
  /** Every POST /reservations/{id}/{action} received, in order, refused ones included. */
  readonly reservationActionCalls: readonly MockActionCall[];
  /** JSON bodies of every accepted POST /auth/register (201). */
  readonly registerBodies: readonly Record<string, unknown>[];
  /** JSON bodies of every POST /auth/verify-email/resend. */
  readonly resendBodies: readonly Record<string, unknown>[];
  /** "METHOD url" of requests to the API origin nobody handles. */
  readonly unhandled: readonly string[];
  /** "METHOD url" of requests to any origin other than the app and the API: aborted. */
  readonly externalRequests: readonly string[];
  /** Contract violations by the app (e.g. missing X-Client). */
  readonly violations: readonly string[];
  /** The refresh token the browser must currently hold, or null (for debugging). */
  readonly currentRefreshToken: string | null;
  /**
   * Resolves once no refresh is in flight and none has started for `quietMs` (default 600 ms,
   * longer than `refreshDelayMs`). Call it before reloading a page on purpose: a reload while a
   * refresh is in flight loses the rotated token on the client, which a real server would also
   * punish with TOKEN_REUSED, and that is not what these tests are about.
   * Rejects with `Error("mockApi.idle() timed out after <timeoutMs> ms ...")` when the mock is
   * still not idle after `timeoutMs` (default 10 000), so a stuck refresh fails the test
   * with a clear message instead of hanging until the test timeout.
   */
  idle(quietMs?: number, timeoutMs?: number): Promise<void>;
};

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": APP_ORIGIN,
  "access-control-allow-credentials": "true",
  vary: "Origin",
};

function problem(status: number, code: string, extras: Record<string, unknown> = {}) {
  return {
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/problem+json" },
    body: JSON.stringify({
      type: "about:blank",
      title: code,
      status,
      code,
      traceId: `mock-${code.toLowerCase()}`,
      ...extras,
    }),
  };
}

function cookieValue(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

function refreshCookie(value: string, secure: boolean, maxAge = 30 * 24 * 3600): string {
  return `refresh_token=${value}; HttpOnly;${secure ? " Secure;" : ""} SameSite=Strict; Path=${API_PREFIX}; Max-Age=${maxAge}`;
}

export async function installMockApi(
  context: BrowserContext,
  options: MockApiOptions = {},
): Promise<MockApi> {
  const expiresIn = options.expiresIn ?? 900;
  const refreshDelayMs = options.refreshDelayMs ?? 150;
  const secure = options.secureCookie ?? true;
  const cookieFromJar = options.cookieFromJar ?? false;

  async function presentedCookie(headers: Record<string, string>): Promise<string | null> {
    if (!cookieFromJar) return cookieValue(headers.cookie, "refresh_token");
    const jar = await context.cookies(`${API_ORIGIN}${API_PREFIX}/auth/refresh`);
    return jar.find((c) => c.name === "refresh_token")?.value ?? null;
  }

  let tokenCounter = 0;
  let family = 0;
  const live = new Map<string, number>(); // unused refresh token -> family
  const used = new Map<string, number>(); // consumed refresh token -> family
  const revoked = new Set<number>();
  const issuedAccessTokens: string[] = [];
  const unhandled: string[] = [];
  const externalRequests: string[] = [];
  const violations: string[] = [];
  const registerBodies: Record<string, unknown>[] = [];
  const resendBodies: Record<string, unknown>[] = [];
  let refreshCalls = 0;
  let logoutCalls = 0;
  let meCalls = 0;
  let onboardingCalls = 0;
  let publishCalls = 0;
  let areaCreateCalls = 0;
  let dashboardCalls = 0;
  let restaurantCalls = 0;
  const reservationSearchQueries: string[] = [];
  const reservationActionCalls: MockActionCall[] = [];
  const reservationCreateBodies: Record<string, unknown>[] = [];
  const createRefusals = [...(options.createRefusals ?? [])];
  // Reservations created with POST /reservations: the first dashboard shift and the search serve them.
  const created: MockReservation[] = [];
  // Items changed by an action, by id: the dashboard and the search serve these over the options.
  const changed = new Map<string, MockReservation>();
  const current = (item: MockReservation) => changed.get(item.id) ?? item;
  const allItems = () => [
    ...(options.dashboard?.shifts ?? []).flatMap((shift) => shift.items),
    ...(options.reservations ?? []),
    ...created,
  ];
  let shiftCreateCalls = 0;
  const shifts: Record<string, unknown>[] = [];
  const areas: Record<string, unknown>[] = [];
  const bookingSettings = {
    confirmationMode: "AUTO",
    defaultDurationMin: 90,
    minPartySize: 1,
    maxPartySize: 10,
    bookingWindowDays: 60,
    minAdvanceMin: 60,
    cancelCutoffMin: 120,
    pendingTtlMin: 30,
    reminderChannels: ["EMAIL"],
    reminderOffsetsMin: [1440],
    paymentPolicy: "NONE",
    noShowFeeCents: null,
    noShowFeeCurrency: "EUR",
    guaranteeMinPartySize: 6,
    cardHoldMin: 15,
    version: 1,
  };
  let published = options.published ?? true;
  const emailVerifiedNow = () => options.emailVerified ?? true;
  const onboardingBody = () => {
    const hasTable = published;
    const hasShift = published;
    const steps = {
      profile: true,
      emailVerified: emailVerifiedNow(),
      hasTable,
      hasShift,
    };
    const missingSteps = (Object.keys(steps) as (keyof typeof steps)[]).filter(
      (key) => !steps[key],
    );
    return {
      complete: missingSteps.length === 0,
      steps,
      missingSteps,
      published,
      publishedAt: published ? "2026-12-01T09:00:00Z" : null,
    };
  };
  let reusedAnswers = 0;
  let currentRefreshToken: string | null = null;
  let inFlight = 0;
  let lastRefreshActivity = 0;

  /**
   * A real server's Set-Cookie is committed to the jar before the browser hands the response to
   * the page. With `route.fulfill` Chromium applies it a few ms AFTER the page already saw the
   * response, so a second tab waiting on the lock could send the old cookie and get a false
   * TOKEN_REUSED. Writing the cookie into the context before fulfilling restores that order.
   * The `Set-Cookie` header is still sent (same value) to exercise the real attributes.
   */
  async function commitCookie(value: string, maxAge = 30 * 24 * 3600) {
    await context.addCookies([
      {
        name: "refresh_token",
        value,
        domain: "localhost",
        path: API_PREFIX,
        httpOnly: true,
        secure,
        sameSite: "Strict",
        expires: Math.floor(Date.now() / 1000) + maxAge,
      },
    ]);
  }

  function newRefreshToken(fam: number): string {
    tokenCounter += 1;
    const token = `rt-${fam}-${tokenCounter}`;
    live.set(token, fam);
    currentRefreshToken = token;
    return token;
  }

  async function tokensResponse(fam: number) {
    tokenCounter += 1;
    const accessToken = `access-${tokenCounter}`;
    issuedAccessTokens.push(accessToken);
    const refreshToken = newRefreshToken(fam);
    await commitCookie(refreshToken);
    return {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "content-type": "application/json",
        "set-cookie": refreshCookie(refreshToken, secure),
      },
      body: JSON.stringify({ accessToken, tokenType: "Bearer", expiresIn }),
    };
  }

  async function answerRefresh(route: Route, headers: Record<string, string>): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, refreshDelayMs));
    const presented = await presentedCookie(headers);
    if (presented !== null && live.has(presented)) {
      const fam = live.get(presented) as number;
      if (revoked.has(fam)) {
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      live.delete(presented);
      used.set(presented, fam);
      await route.fulfill(await tokensResponse(fam));
      return;
    }
    if (presented !== null && used.has(presented)) {
      reusedAnswers += 1;
      revoked.add(used.get(presented) as number);
      await route.fulfill(problem(401, "TOKEN_REUSED"));
      return;
    }
    await route.fulfill(problem(401, "UNAUTHORIZED"));
  }

  async function handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();

    if (method === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          ...CORS_HEADERS,
          "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers": "content-type,authorization,x-client,idempotency-key",
          "access-control-max-age": "600",
        },
      });
      return;
    }

    const headers = await request.allHeaders();
    const path = url.pathname;

    if (method === "POST" && path === `${API_PREFIX}/auth/refresh`) {
      refreshCalls += 1;
      if (headers["x-client"] !== "web") {
        violations.push("POST /auth/refresh without X-Client: web");
        await route.fulfill(problem(400, "BAD_REQUEST"));
        return;
      }
      inFlight += 1;
      lastRefreshActivity = Date.now();
      try {
        await answerRefresh(route, headers);
      } finally {
        inFlight -= 1;
        lastRefreshActivity = Date.now();
      }
      return;
    }

    if (method === "POST" && path === `${API_PREFIX}/auth/login`) {
      if (headers["x-client"] !== "web") {
        violations.push("POST /auth/login without X-Client: web");
      }
      const body = request.postDataJSON() as {
        email?: string;
        password?: string;
      } | null;
      if (body?.email === MOCK_EMAIL && body?.password === MOCK_PASSWORD) {
        family += 1;
        await route.fulfill(await tokensResponse(family));
      } else {
        await route.fulfill(problem(401, "INVALID_CREDENTIALS"));
      }
      return;
    }

    if (method === "POST" && path === `${API_PREFIX}/auth/register`) {
      const body = request.postDataJSON() as Record<string, unknown>;
      if (body.password === MOCK_WEAK_PASSWORD) {
        await route.fulfill({
          status: 400,
          headers: {
            ...CORS_HEADERS,
            "content-type": "application/problem+json",
          },
          body: JSON.stringify({
            type: "about:blank",
            title: "VALIDATION_ERROR",
            status: 400,
            code: "VALIDATION_ERROR",
            traceId: "mock-validation",
            errors: [{ field: "password", message: MOCK_WEAK_PASSWORD_MESSAGE }],
          }),
        });
        return;
      }
      registerBodies.push(body);
      await route.fulfill({
        status: 201,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ message: "ok" }),
      });
      return;
    }

    if (method === "POST" && path === `${API_PREFIX}/auth/verify-email/resend`) {
      resendBodies.push(request.postDataJSON() as Record<string, unknown>);
      await route.fulfill({
        status: 202,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ message: "ok" }),
      });
      return;
    }

    if (method === "GET" && path === `${API_PREFIX}/me`) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push("GET /me without a Bearer token");
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      meCalls += 1;
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          id: "11111111-1111-4111-8111-111111111111",
          email: MOCK_EMAIL,
          fullName: "Mock Manager",
          locale: "it",
          emailVerified: options.emailVerified ?? true,
          memberships: [
            {
              restaurantId: MOCK_RESTAURANT_ID,
              restaurantName: MOCK_RESTAURANT_NAME,
              restaurantSlug: "trattoria-mock",
              role: "OWNER",
            },
          ],
        }),
      });
      return;
    }

    if (method === "GET" && path === `${API_PREFIX}/dashboard/today`) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push("GET /dashboard/today without a Bearer token");
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      dashboardCalls += 1;
      const count = (items: MockReservation[], status: string) =>
        items.filter((item) => item.status === status).length;
      const shifts = (
        options.dashboard?.shifts ?? [
          {
            shiftId: "cccccccc-0000-4000-8000-000000000001",
            name: "Cena",
            start: "19:00",
            lastSeating: "21:30",
            items: [],
          },
        ]
      ).map((shift, index) => {
        const own = index === 0 ? [...shift.items, ...created] : shift.items;
        const items = own.map(current);
        const added = own.length - shift.items.length;
        const addedCovers = own.slice(shift.items.length).reduce((sum, i) => sum + i.partySize, 0);
        // Explicit counters move by the difference the actions made; derived ones follow the items.
        const pending = count(items, "PENDING") - count(shift.items, "PENDING");
        const seated = count(items, "SEATED") - count(shift.items, "SEATED");
        return {
          areaId: null,
          reservations: items.length,
          covers: items.reduce((sum, item) => sum + item.partySize, 0),
          ...shift,
          ...(shift.reservations === undefined ? {} : { reservations: shift.reservations + added }),
          ...(shift.covers === undefined ? {} : { covers: shift.covers + addedCovers }),
          pending: (shift.pending ?? count(shift.items, "PENDING")) + pending,
          seated: (shift.seated ?? count(shift.items, "SEATED")) + seated,
          items,
        };
      });
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          date: new Date().toISOString().slice(0, 10),
          timezone: options.dashboard?.timezone ?? "Europe/Rome",
          generatedAt: new Date().toISOString(),
          shifts,
        }),
      });
      return;
    }

    if (method === "GET" && path === `${API_PREFIX}/reservations`) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push("GET /reservations without a Bearer token");
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      const q = url.searchParams.get("q") ?? "";
      reservationSearchQueries.push(q);
      const needle = q.toLowerCase();
      const pool = [
        ...(options.reservations ??
          (options.dashboard?.shifts ?? []).flatMap((shift) => shift.items)),
        ...created,
      ].map(current);
      const items = pool.filter((item) =>
        [item.code, item.guest.fullName, item.guest.email, item.guest.phone].some((field) =>
          field.toLowerCase().includes(needle),
        ),
      );
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({ items }),
      });
      return;
    }

    if (method === "GET" && path === `${API_PREFIX}/restaurant`) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push("GET /restaurant without a Bearer token");
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      restaurantCalls += 1;
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          id: MOCK_RESTAURANT_ID,
          slug: "trattoria-mock",
          name: MOCK_RESTAURANT_NAME,
          logoUrl: null,
          timezone: options.dashboard?.timezone ?? "Europe/Rome",
          phone: null,
          email: null,
          addressLine: null,
          city: null,
          postalCode: null,
          countryCode: "IT",
          defaultLocale: "it",
          supportedLocales: ["it"],
          published: options.published ?? true,
          publishedAt: null,
          version: 1,
        }),
      });
      return;
    }

    if (method === "POST" && path === `${API_PREFIX}/reservations`) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push("POST /reservations without a Bearer token");
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      const sent = request.postDataJSON() as {
        startAt?: string;
        partySize: number;
        guest: { fullName?: string | null; email?: string | null; phone?: string | null };
        tableIds?: string[];
        walkIn?: boolean;
        guestNotes?: string | null;
        internalNotes?: string | null;
      };
      reservationCreateBodies.push(sent as unknown as Record<string, unknown>);
      const refusal = createRefusals.shift() ?? null;
      const forced = (sent as { force?: boolean }).force === true;
      if (refusal !== null && !(refusal.status === 422 && forced)) {
        await route.fulfill(problem(refusal.status, refusal.code, refusal.extras));
        return;
      }
      const startAt = sent.startAt ?? new Date().toISOString();
      const chosen = (options.floor?.tables ?? []).find((table) => table.id === sent.tableIds?.[0]);
      const item: MockReservation = {
        id: `eeeeeeee-0000-4000-8000-${String(created.length + 100).padStart(12, "0")}`,
        code: `N3W${String(created.length + 1).padStart(3, "0")}`,
        status: sent.walkIn ? "SEATED" : "CONFIRMED",
        source: "MANAGER",
        partySize: sent.partySize,
        startAt,
        endAt: new Date(Date.parse(startAt) + 90 * 60_000).toISOString(),
        guest: {
          fullName: sent.guest.fullName ?? "",
          email: sent.guest.email ?? "",
          phone: sent.guest.phone ?? "",
        },
        tables: [
          {
            id: String(chosen?.id ?? MOCK_TABLE.id),
            label: String(chosen?.label ?? MOCK_TABLE.label),
          },
        ],
        guestNotes: sent.guestNotes ?? null,
        internalNotes: sent.internalNotes ?? null,
        version: 1,
      };
      created.push(item);
      await route.fulfill({
        status: 201,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify(item),
      });
      return;
    }

    const actionMatch = /^\/api\/v1\/manager\/reservations\/([^/]+)\/([^/]+)$/.exec(path);
    if (method === "POST" && actionMatch) {
      const [, id, action] = actionMatch;
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push("POST /reservations/{id}/{action} without a Bearer token");
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      const text = request.postData();
      const body = text ? (JSON.parse(text) as MockActionCall["body"]) : undefined;
      reservationActionCalls.push({ id, action, body });
      const rule = ACTION_TABLE[action];
      const found = allItems().find((item) => item.id === id);
      if (!rule || !found) {
        await route.fulfill(problem(404, "NOT_FOUND"));
        return;
      }
      if ((body?.reason ?? "").length > 500) {
        await route.fulfill({
          status: 400,
          headers: { ...CORS_HEADERS, "content-type": "application/problem+json" },
          body: JSON.stringify({
            type: "about:blank",
            title: "VALIDATION_ERROR",
            status: 400,
            code: "VALIDATION_ERROR",
            traceId: "mock-validation_error",
            errors: [{ field: "reason", message: "reason must be at most 500 characters" }],
          }),
        });
        return;
      }
      const item = current(found);
      if (!rule.from.includes(item.status)) {
        await route.fulfill(problem(409, "INVALID_STATE_TRANSITION"));
        return;
      }
      // Backend rule (E8-5): no-show only from startAt + 15 min (default grace period).
      if (action === "no-show" && Date.now() < Date.parse(item.startAt) + 15 * 60_000) {
        await route.fulfill(problem(409, "INVALID_STATE_TRANSITION"));
        return;
      }
      const next = { ...item, status: rule.to, version: item.version + 1 };
      changed.set(id, next);
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify(next),
      });
      return;
    }

    if (path === `${API_PREFIX}/shifts` && (method === "GET" || method === "POST")) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push(`${method} ${path} without a Bearer token`);
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      if (method === "POST") {
        shiftCreateCalls += 1;
        const sent = request.postDataJSON() as Record<string, unknown>;
        if ((options.shiftOverlapDays ?? []).includes(Number(sent.dayOfWeek))) {
          await route.fulfill(problem(409, "SHIFT_OVERLAP"));
          return;
        }
        const shift = {
          areaId: null,
          crossesMidnight: false,
          seatings: [],
          ...sent,
          id: `44444444-4444-4444-8444-${String(shifts.length + 1).padStart(12, "0")}`,
          version: 0,
        };
        shifts.push(shift);
        await route.fulfill({
          status: 201,
          headers: { ...CORS_HEADERS, "content-type": "application/json" },
          body: JSON.stringify(shift),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { ...CORS_HEADERS, "content-type": "application/json" },
        body: JSON.stringify([...(options.shifts ?? DEFAULT_SHIFTS), ...shifts]),
      });
      return;
    }

    if (
      (method === "GET" &&
        [
          `${API_PREFIX}/restaurant/onboarding`,
          `${API_PREFIX}/areas`,
          `${API_PREFIX}/tables`,
        ].includes(path)) ||
      (method === "POST" &&
        [`${API_PREFIX}/restaurant/publish`, `${API_PREFIX}/areas`].includes(path)) ||
      [
        ["GET", `${API_PREFIX}/restaurant/booking-settings`],
        ["PUT", `${API_PREFIX}/restaurant/booking-settings`],
      ].some(([m, p]) => m === method && p === path)
    ) {
      if (!(headers.authorization ?? "").startsWith("Bearer ")) {
        violations.push(`${method} ${path} without a Bearer token`);
        await route.fulfill(problem(401, "UNAUTHORIZED"));
        return;
      }
      const json = (status: number, body: unknown) =>
        route.fulfill({
          status,
          headers: { ...CORS_HEADERS, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      if (path.endsWith("/restaurant/booking-settings")) {
        if (method === "PUT") {
          const sent = request.postDataJSON() as { confirmationMode?: string };
          bookingSettings.confirmationMode =
            sent.confirmationMode ?? bookingSettings.confirmationMode;
          bookingSettings.version += 1;
        }
        await json(200, bookingSettings);
        return;
      }
      if (method === "POST" && path.endsWith("/areas")) {
        areaCreateCalls += 1;
        const sent = request.postDataJSON() as Record<string, unknown>;
        const area = {
          id: `33333333-3333-4333-8333-${String(areas.length + 1).padStart(12, "0")}`,
          name: sent.name,
          kind: sent.kind,
          bookableOnline: sent.bookableOnline ?? true,
          sortOrder: sent.sortOrder ?? 0,
          version: 0,
        };
        areas.push(area);
        await json(201, area);
        return;
      }
      if (path.endsWith("/areas")) {
        await json(200, [...(options.floor?.areas ?? []), ...areas]);
        return;
      }
      if (path.endsWith("/tables")) {
        await json(200, options.floor?.tables ?? []);
        return;
      }
      if (method === "POST") {
        publishCalls += 1;
        const body = onboardingBody();
        if (!body.complete) {
          await route.fulfill({
            status: 422,
            headers: {
              ...CORS_HEADERS,
              "content-type": "application/problem+json",
            },
            body: JSON.stringify({
              type: "about:blank",
              title: "ONBOARDING_INCOMPLETE",
              status: 422,
              code: "ONBOARDING_INCOMPLETE",
              traceId: "mock-onboarding-incomplete",
              missingSteps: body.missingSteps,
            }),
          });
          return;
        }
        published = true;
        await json(200, onboardingBody());
        return;
      }
      onboardingCalls += 1;
      await json(200, onboardingBody());
      return;
    }

    if (method === "POST" && path === `${API_PREFIX}/auth/logout`) {
      logoutCalls += 1;
      const presented = await presentedCookie(headers);
      const fam = presented === null ? undefined : (live.get(presented) ?? used.get(presented));
      if (fam !== undefined) revoked.add(fam);
      // Commit the removal before answering: Chromium applies a fulfilled Set-Cookie late.
      await context.clearCookies({ name: "refresh_token" });
      await route.fulfill({
        status: 204,
        headers: {
          ...CORS_HEADERS,
          "set-cookie": refreshCookie("", secure, 0),
        },
      });
      return;
    }

    unhandled.push(`${method} ${request.url()}`);
    await route.fulfill(problem(501, "MOCK_NOT_IMPLEMENTED"));
  }

  // Catch-all first (later routes win): anything that is neither the app nor the API is aborted.
  await context.route(
    (url) => url.origin !== APP_ORIGIN && url.origin !== API_ORIGIN,
    async (route) => {
      const request = route.request();
      externalRequests.push(`${request.method()} ${request.url()}`);
      await route.abort("blockedbyclient");
    },
  );

  // Everything on the API origin, so nothing can reach a real backend on port 8080.
  await context.route(`${API_ORIGIN}/**`, handle);

  if (options.signedIn) {
    family += 1;
    const token = newRefreshToken(family);
    await context.addCookies([
      {
        name: "refresh_token",
        value: token,
        domain: "localhost",
        path: API_PREFIX,
        httpOnly: true,
        secure,
        sameSite: "Strict",
        expires: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
      },
    ]);
  }

  return {
    get refreshCalls() {
      return refreshCalls;
    },
    get reusedAnswers() {
      return reusedAnswers;
    },
    get logoutCalls() {
      return logoutCalls;
    },
    get meCalls() {
      return meCalls;
    },
    get onboardingCalls() {
      return onboardingCalls;
    },
    get publishCalls() {
      return publishCalls;
    },
    get areaCreateCalls() {
      return areaCreateCalls;
    },
    get shiftCreateCalls() {
      return shiftCreateCalls;
    },
    get dashboardCalls() {
      return dashboardCalls;
    },
    get restaurantCalls() {
      return restaurantCalls;
    },
    reservationSearchQueries,
    reservationActionCalls,
    reservationCreateBodies,
    issuedAccessTokens,
    registerBodies,
    resendBodies,
    unhandled,
    externalRequests,
    violations,
    get currentRefreshToken() {
      return currentRefreshToken;
    },
    async idle(quietMs = 600, timeoutMs = 10_000) {
      const startedAt = Date.now();
      while (inFlight > 0 || Date.now() - lastRefreshActivity < quietMs) {
        if (Date.now() - startedAt >= timeoutMs) {
          throw new Error(
            `mockApi.idle() timed out after ${timeoutMs} ms: ${inFlight} refresh(es) still in flight, last refresh activity ${Date.now() - lastRefreshActivity} ms ago (quietMs ${quietMs})`,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    },
  };
}

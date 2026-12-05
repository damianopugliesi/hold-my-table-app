/**
 * Test helpers for the setup chapter (03): typed fixtures and MSW handlers for every setup
 * endpoint (restaurant, onboarding, publish, booking settings, areas, tables, shifts), a `/me`
 * body with a role, and a log of the requests received (body and query).
 *
 * Shapes come from docs/api-contract/openapi.yaml. The handlers are stateful in a minimal way:
 * POST adds to the list, PATCH / PUT merge the body and bump `version`, DELETE removes. Error
 * cases are set with `server.use(...)` in the test, after `mockSetupApi`, using `problem`.
 * Later tasks extend this file, they do not copy it.
 */
import { HttpResponse, http } from "msw";

import type { components } from "@/api/schema";

import { ME_URL, meBody } from "./sessionHandlers";
import { server } from "./server";

const BASE = "http://localhost:8080/api/v1/manager";

type Schemas = components["schemas"];
export type Me = Schemas["MeResponse"];
export type Restaurant = Schemas["ManagerRestaurantResponse"];
export type Onboarding = Schemas["OnboardingResponse"];
export type BookingSettings = Schemas["BookingSettingsResponse"];
export type Area = Schemas["AreaResponse"];
export type Table = Schemas["TableResponse"];
export type Shift = Schemas["ShiftResponse"];

export const SETUP_URLS = {
  restaurant: `${BASE}/restaurant`,
  onboarding: `${BASE}/restaurant/onboarding`,
  publish: `${BASE}/restaurant/publish`,
  bookingSettings: `${BASE}/restaurant/booking-settings`,
  areas: `${BASE}/areas`,
  tables: `${BASE}/tables`,
  shifts: `${BASE}/shifts`,
} as const;

export const RESTAURANT_ID = "22222222-2222-4222-8222-222222222222";
export const OTHER_RESTAURANT_ID = "33333333-3333-4333-8333-333333333333";

export const restaurantFixture: Restaurant = {
  id: RESTAURANT_ID,
  slug: "trattoria-rossi",
  name: "Trattoria Rossi",
  logoUrl: null,
  timezone: "Europe/Rome",
  phone: "+390212345678",
  email: "info@example.test",
  addressLine: "Via Roma 1",
  city: "Milano",
  postalCode: "20121",
  countryCode: "IT",
  defaultLocale: "it",
  supportedLocales: ["it"],
  published: false,
  publishedAt: null,
  version: 3,
};

export const onboardingFixture: Onboarding = {
  complete: false,
  steps: { profile: true, emailVerified: true, hasTable: false, hasShift: false },
  missingSteps: ["hasTable", "hasShift"],
  published: false,
  publishedAt: null,
};

/** Every step done, not published yet: the "Pubblica il locale" button is enabled for an OWNER. */
export const onboardingCompleteFixture: Onboarding = {
  complete: true,
  steps: { profile: true, emailVerified: true, hasTable: true, hasShift: true },
  missingSteps: [],
  published: false,
  publishedAt: null,
};

/** Published restaurant: no Onboarding tab, no redirect from `/`. */
export const onboardingPublishedFixture: Onboarding = {
  ...onboardingCompleteFixture,
  published: true,
  publishedAt: "2026-12-01T09:00:00Z",
};

export const bookingSettingsFixture: BookingSettings = {
  confirmationMode: "AUTO",
  defaultDurationMin: 90,
  minPartySize: 1,
  maxPartySize: 10,
  bookingWindowDays: 60,
  minAdvanceMin: 60,
  cancelCutoffMin: 120,
  pendingTtlMin: 120,
  reminderChannels: ["EMAIL"],
  reminderOffsetsMin: [1440],
  paymentPolicy: "NONE",
  noShowFeeCents: null,
  noShowFeeCurrency: "EUR",
  guaranteeMinPartySize: 6,
  cardHoldMin: 15,
  version: 2,
};

export const areaFixture: Area = {
  id: "aaaaaaaa-0000-4000-8000-000000000001",
  name: "Sala",
  kind: "INDOOR",
  bookableOnline: true,
  sortOrder: 0,
  version: 1,
};

export const counterAreaFixture: Area = {
  id: "aaaaaaaa-0000-4000-8000-000000000002",
  name: "Bancone omakase",
  kind: "COUNTER",
  bookableOnline: true,
  sortOrder: 1,
  version: 1,
};

export const outdoorAreaFixture: Area = {
  id: "aaaaaaaa-0000-4000-8000-000000000003",
  name: "Terrazza",
  kind: "OUTDOOR",
  bookableOnline: true,
  sortOrder: 2,
  version: 1,
};

export const tableFixture: Table = {
  id: "bbbbbbbb-0000-4000-8000-000000000001",
  areaId: areaFixture.id,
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

export const counterTableFixture: Table = {
  id: "bbbbbbbb-0000-4000-8000-000000000002",
  areaId: counterAreaFixture.id,
  label: "Omakase",
  kind: "COUNTER",
  shared: true,
  minSeats: 1,
  maxSeats: 8,
  maxPartySize: null,
  active: true,
  sortOrder: 1,
  version: 1,
};

export const shiftFixture: Shift = {
  id: "cccccccc-0000-4000-8000-000000000001",
  areaId: null,
  name: "Cena",
  dayOfWeek: 3,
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
};

let shiftCounter = 0;

/** A fresh shift id on every call, so two factory shifts never share an id. */
const nextShiftId = () => {
  shiftCounter += 1;
  return `cccccccc-0000-4000-8000-${String(shiftCounter + 100).padStart(12, "0")}`;
};

/** An active ROLLING Friday (`dayOfWeek` 5) shift 19:00-21:30 every 30 minutes, all areas. */
export function rollingShift(overrides: Partial<Shift> = {}): Shift {
  return {
    ...shiftFixture,
    id: nextShiftId(),
    name: "Cena",
    dayOfWeek: 5,
    start: "19:00",
    lastSeating: "21:30",
    crossesMidnight: false,
    seatingMode: "ROLLING",
    slotInterval: 30,
    seatings: [],
    ...overrides,
  };
}

/** An active FIXED Friday shift with the seatings 19:00 and 21:15 (no `slotInterval`). */
export function fixedShift(overrides: Partial<Shift> = {}): Shift {
  return rollingShift({
    name: "Cena a turni",
    start: "19:00",
    lastSeating: "21:15",
    seatingMode: "FIXED",
    slotInterval: null,
    seatings: ["19:00", "21:15"],
    ...overrides,
  });
}

/** An active ROLLING Friday shift 22:00 -> 01:00 every 30 minutes, `crossesMidnight`. */
export function midnightShift(overrides: Partial<Shift> = {}): Shift {
  return rollingShift({
    name: "Notte",
    start: "22:00",
    lastSeating: "01:00",
    crossesMidnight: true,
    ...overrides,
  });
}

/** A `rollingShift` limited to one area. */
export function areaShift(areaId: string, overrides: Partial<Shift> = {}): Shift {
  return rollingShift({ areaId, ...overrides });
}

export type Role = "OWNER" | "MANAGER" | "STAFF";

/**
 * A `GET /me` body with memberships. `roles` is the role of each membership, in order; the first
 * one belongs to `RESTAURANT_ID`, the others to other restaurants (`OTHER_RESTAURANT_ID` for the
 * second). Pass `memberships` to take full control.
 */
export function meBodyWithRole(
  roles: Role | Role[] = "OWNER",
  memberships?: Me["memberships"],
): Me {
  const list = Array.isArray(roles) ? roles : [roles];
  const ids = [RESTAURANT_ID, OTHER_RESTAURANT_ID, "44444444-4444-4444-8444-444444444444"];
  return {
    ...meBody(),
    memberships:
      memberships ??
      list.map((role, i) => ({
        restaurantId: ids[i] ?? `55555555-5555-4555-8555-55555555555${i}`,
        restaurantName: i === 0 ? restaurantFixture.name : `Other ${i}`,
        restaurantSlug: i === 0 ? restaurantFixture.slug : `other-${i}`,
        role,
      })),
  } as Me;
}

/** Answers `GET /me` with `meBodyWithRole(roles)`; returns a counter of the requests. */
export function mockMeWithRole(roles: Role | Role[] = "OWNER", memberships?: Me["memberships"]) {
  const calls = { n: 0 };
  server.use(
    http.get(ME_URL, () => {
      calls.n += 1;
      return HttpResponse.json(meBodyWithRole(roles, memberships));
    }),
  );
  return calls;
}

export type RecordedRequest = {
  method: string;
  /** Path after `/api/v1/manager`, e.g. `/tables/<id>`. */
  path: string;
  /** Parsed JSON body, `undefined` when there was none. */
  body: unknown;
  /** Query string as an object, e.g. `{ force: 'true' }`. */
  query: Record<string, string>;
};

export type SetupApiOptions = {
  restaurant?: Restaurant;
  onboarding?: Onboarding;
  bookingSettings?: BookingSettings;
  areas?: Area[];
  tables?: Table[];
  shifts?: Shift[];
};

export type SetupApi = {
  /** Every request received by a setup handler, in order. */
  requests: RecordedRequest[];
  /** Requests with the given method and path (path after `/api/v1/manager`, exact). */
  requestsTo(method: string, path: string): RecordedRequest[];
  /** Current server-side state. */
  state: Required<SetupApiOptions>;
};

async function record(request: Request, requests: RecordedRequest[]): Promise<RecordedRequest> {
  const url = new URL(request.url);
  const text = ["GET", "DELETE", "HEAD"].includes(request.method) ? "" : await request.text();
  const entry: RecordedRequest = {
    method: request.method,
    path: url.pathname.replace("/api/v1/manager", ""),
    body: text === "" ? undefined : (JSON.parse(text) as unknown),
    query: Object.fromEntries(url.searchParams.entries()),
  };
  requests.push(entry);
  return entry;
}

let idCounter = 0;
const newId = () => {
  idCounter += 1;
  return `dddddddd-0000-4000-8000-${String(idCounter).padStart(12, "0")}`;
};

const notFound = () =>
  HttpResponse.json(
    {
      type: "about:blank",
      title: "NOT_FOUND",
      status: 404,
      code: "NOT_FOUND",
      traceId: "t-1",
    },
    { status: 404, headers: { "Content-Type": "application/problem+json" } },
  );

/** Handlers for one collection (`/areas`, `/tables`, `/shifts`) over a mutable array. */
function collection<T extends { id: string; version: number }>(
  url: string,
  items: T[],
  requests: RecordedRequest[],
  create: (body: Record<string, unknown>) => T,
) {
  return [
    http.get(url, async ({ request }) => {
      await record(request, requests);
      return HttpResponse.json(items);
    }),
    http.post(url, async ({ request }) => {
      const { body } = await record(request, requests);
      const item = create(body as Record<string, unknown>);
      items.push(item);
      return HttpResponse.json(item, { status: 201 });
    }),
    http.patch(`${url}/:id`, async ({ request, params }) => {
      const { body } = await record(request, requests);
      const index = items.findIndex((i) => i.id === params.id);
      if (index === -1) return notFound();
      items[index] = {
        ...items[index],
        ...(body as Record<string, unknown>),
        version: items[index].version + 1,
      };
      return HttpResponse.json(items[index]);
    }),
    http.delete(`${url}/:id`, async ({ request, params }) => {
      await record(request, requests);
      const index = items.findIndex((i) => i.id === params.id);
      if (index === -1) return notFound();
      items.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}

/**
 * Registers handlers for every setup endpoint with the fixtures above (override with `options`)
 * and records every request. Call it after the session handlers (`mockRefreshSignedIn`,
 * `mockMe` / `mockMeWithRole`). Lists are copied, the fixtures are never mutated.
 */
export function mockSetupApi(options: SetupApiOptions = {}): SetupApi {
  const requests: RecordedRequest[] = [];
  activeLog = requests;
  const state: Required<SetupApiOptions> = {
    restaurant: { ...(options.restaurant ?? restaurantFixture) },
    onboarding: { ...(options.onboarding ?? onboardingFixture) },
    bookingSettings: { ...(options.bookingSettings ?? bookingSettingsFixture) },
    areas: [...(options.areas ?? [areaFixture, counterAreaFixture])],
    tables: [...(options.tables ?? [tableFixture, counterTableFixture])],
    shifts: [...(options.shifts ?? [shiftFixture])],
  };

  server.use(
    http.get(SETUP_URLS.restaurant, async ({ request }) => {
      await record(request, requests);
      return HttpResponse.json(state.restaurant);
    }),
    http.put(SETUP_URLS.restaurant, async ({ request }) => {
      const { body } = await record(request, requests);
      state.restaurant = {
        ...state.restaurant,
        ...(body as Record<string, unknown>),
        version: state.restaurant.version + 1,
      };
      return HttpResponse.json(state.restaurant);
    }),
    http.get(SETUP_URLS.onboarding, async ({ request }) => {
      await record(request, requests);
      return HttpResponse.json(state.onboarding);
    }),
    http.post(SETUP_URLS.publish, async ({ request }) => {
      await record(request, requests);
      state.onboarding = {
        ...state.onboarding,
        complete: true,
        missingSteps: [],
        published: true,
        publishedAt: "2026-12-03T10:00:00Z",
      };
      state.restaurant = { ...state.restaurant, published: true };
      return HttpResponse.json(state.onboarding);
    }),
    http.get(SETUP_URLS.bookingSettings, async ({ request }) => {
      await record(request, requests);
      return HttpResponse.json(state.bookingSettings);
    }),
    http.put(SETUP_URLS.bookingSettings, async ({ request }) => {
      const { body } = await record(request, requests);
      state.bookingSettings = {
        ...state.bookingSettings,
        ...(body as Record<string, unknown>),
        version: state.bookingSettings.version + 1,
      };
      return HttpResponse.json(state.bookingSettings);
    }),
    ...collection(SETUP_URLS.areas, state.areas, requests, (b) => ({
      bookableOnline: true,
      sortOrder: state.areas.length,
      ...(b as Partial<Area>),
      id: newId(),
      name: String(b.name),
      kind: b.kind as Area["kind"],
      version: 1,
    })),
    ...collection(SETUP_URLS.tables, state.tables, requests, (b) => ({
      minSeats: 1,
      maxPartySize: null,
      active: true,
      sortOrder: state.tables.length,
      ...(b as Partial<Table>),
      id: newId(),
      areaId: String(b.areaId),
      label: String(b.label),
      kind: b.kind as Table["kind"],
      shared: b.kind === "COUNTER",
      maxSeats: Number(b.maxSeats),
      version: 1,
    })),
    ...collection(SETUP_URLS.shifts, state.shifts, requests, (b) => ({
      areaId: null,
      slotInterval: null,
      seatings: [],
      durationMin: null,
      maxCovers: null,
      active: true,
      ...(b as Partial<Shift>),
      id: newId(),
      name: String(b.name),
      dayOfWeek: Number(b.dayOfWeek),
      start: String(b.start),
      lastSeating: String(b.lastSeating),
      crossesMidnight: String(b.lastSeating) < String(b.start),
      seatingMode: b.seatingMode as Shift["seatingMode"],
      version: 1,
    })),
  );

  return {
    requests,
    requestsTo: (method, path) => requests.filter((r) => r.method === method && r.path === path),
    state,
  };
}

/** Request log of the latest `mockSetupApi`, where `intercept` also records what it answers. */
let activeLog: RecordedRequest[] | null = null;

export type InterceptCall = {
  /** 1-based number of the call to this handler. */
  n: number;
  request: Request;
};

/**
 * Puts a handler in front of the ones from `mockSetupApi` for one method and URL (for items,
 * pass `${SETUP_URLS.tables}/:id`). `make` runs on every matching call: return a `Response`
 * (e.g. `problem(409, ...)`) to answer it, or `undefined` to let the request fall through to the
 * recording handler. `make` may be async to hold the response back (do not read the body there).
 * With `{ record: true }` the requests it answers are also recorded, in the log of the latest
 * `mockSetupApi` (so `requestsTo` counts the refused attempts too); by default they are not.
 * Returns the call counter.
 */
export function intercept(
  method: "get" | "post" | "put" | "patch" | "delete",
  url: string,
  make: (call: InterceptCall) => Response | undefined | Promise<Response | undefined>,
  options: { record?: boolean } = {},
) {
  const calls = { n: 0 };
  server.use(
    http[method](url, async ({ request }) => {
      calls.n += 1;
      const response = await make({ n: calls.n, request });
      if (options.record === true && response !== undefined && activeLog !== null) {
        await record(request.clone(), activeLog);
      }
      return response;
    }),
  );
  return calls;
}

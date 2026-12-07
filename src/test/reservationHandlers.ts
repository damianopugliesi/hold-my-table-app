/**
 * Test helpers for the reservations chapter (04): typed factories and MSW handlers for
 * `GET /dashboard/today`, `GET /reservations` (search by `q`) and
 * `POST /reservations/{id}/{action}`. Shapes and behaviour come from
 * docs/api-contract/openapi.yaml (`getTodayDashboard`, `listManagerReservations`,
 * `applyReservationAction`).
 *
 * Every `mock*` registers its handler with `server.use` and returns what it recorded. Error cases
 * come from the resolver, which may return a `Response` (use `problem` from ./problem).
 * Later tasks extend this file, they do not copy it.
 */
import { HttpResponse, http } from "msw";

import type { components } from "@/api/schema";
import type { ReservationAction, ReservationStatus } from "@/features/reservations/status";

import { server } from "./server";

export type { ReservationAction, ReservationStatus };

const BASE = "http://localhost:8080/api/v1/manager";

type Schemas = components["schemas"];
export type ReservationItem = Schemas["ReservationItem"];
export type DashboardBody = Schemas["DashboardResponse"];
export type DashboardShift = DashboardBody["shifts"][number];
export type ReservationPage = Schemas["ReservationPage"];
export type ReservationActionBody = Schemas["ReservationActionRequest"];
export type CreateReservationBody = Schemas["ManagerCreateReservationRequest"];

export const RESERVATION_URLS = {
  dashboard: `${BASE}/dashboard/today`,
  search: `${BASE}/reservations`,
  /** Full URL of one action, e.g. `.../reservations/<id>/confirm`. */
  action: (id: string, action: ReservationAction) => `${BASE}/reservations/${id}/${action}`,
  /** MSW pattern matching every action. */
  actionPattern: `${BASE}/reservations/:id/:action`,
  /** `POST /reservations` (`createManagerReservation`). */
  create: `${BASE}/reservations`,
} as const;

/** Resulting status of each action (the `applyReservationAction` table of the contract). */
export const ACTION_TARGET_STATUS: Record<ReservationAction, ReservationStatus> = {
  confirm: "CONFIRMED",
  reject: "REJECTED",
  seat: "SEATED",
  unseat: "CONFIRMED",
  complete: "COMPLETED",
  "no-show": "NO_SHOW",
  cancel: "CANCELLED_BY_RESTAURANT",
};

export const RESERVATION_ID = "eeeeeeee-0000-4000-8000-000000000001";
export const SHIFT_ID = "cccccccc-0000-4000-8000-000000000001";

/** A `CONFIRMED` reservation of 2 on the fixture day (2026-12-03, Europe/Rome), 20:00 local. */
export function reservationItem(overrides: Partial<ReservationItem> = {}): ReservationItem {
  return {
    id: RESERVATION_ID,
    code: "K7MPQ2",
    status: "CONFIRMED",
    source: "WIDGET",
    partySize: 2,
    startAt: "2026-12-03T19:00:00Z",
    endAt: "2026-12-03T20:30:00Z",
    guest: { fullName: "Mario Bianchi", email: "mario@example.test", phone: "+390212345678" },
    tables: [{ id: "bbbbbbbb-0000-4000-8000-000000000001", label: "T1" }],
    guestNotes: null,
    internalNotes: null,
    version: 1,
    ...overrides,
  };
}

/**
 * A dashboard shift. `reservations`, `covers`, `pending` and `seated` are derived from `items`
 * (all items, sum of party sizes, PENDING items, SEATED items) unless given in `overrides`.
 */
export function dashboardShift(
  overrides: Partial<DashboardShift> = {},
  items: ReservationItem[] = overrides.items ?? [],
): DashboardShift {
  return {
    shiftId: SHIFT_ID,
    name: "Cena",
    areaId: null,
    start: "19:00",
    lastSeating: "21:30",
    reservations: items.length,
    covers: items.reduce((sum, i) => sum + i.partySize, 0),
    pending: items.filter((i) => i.status === "PENDING").length,
    seated: items.filter((i) => i.status === "SEATED").length,
    ...overrides,
    items,
  };
}

/** A dashboard of one shift with `items`; pass `shifts` to take full control. */
export function dashboardBody(
  overrides: Partial<DashboardBody> = {},
  items: ReservationItem[] = [],
): DashboardBody {
  return {
    date: "2026-12-03",
    timezone: "Europe/Rome",
    generatedAt: "2026-12-03T17:30:00Z",
    shifts: [dashboardShift({}, items)],
    ...overrides,
  };
}

export type DashboardResolver = (call: number) => DashboardBody | Response;

/**
 * Answers `GET /dashboard/today` with a body, or with `resolver(call)` (1-based call number)
 * which may return a `Response` for errors. `calls.n` counts the requests received.
 */
export function mockDashboard(bodyOrResolver: DashboardBody | DashboardResolver = dashboardBody()) {
  const calls = { n: 0 };
  server.use(
    http.get(RESERVATION_URLS.dashboard, () => {
      calls.n += 1;
      const answer =
        typeof bodyOrResolver === "function" ? bodyOrResolver(calls.n) : bodyOrResolver;
      return answer instanceof Response ? answer : HttpResponse.json(answer);
    }),
  );
  return calls;
}

export type SearchResolver = (q: string, call: number) => ReservationPage | Response;

/**
 * Answers `GET /reservations`. `resolver(q, call)` gets the `q` query parameter (empty string
 * when absent) and the 1-based call number. `queries` lists every `q` received, in order.
 */
export function mockReservationSearch(resolver: SearchResolver = () => ({ items: [] })) {
  const recorded = { queries: [] as string[], calls: 0 };
  server.use(
    http.get(RESERVATION_URLS.search, ({ request }) => {
      const q = new URL(request.url).searchParams.get("q") ?? "";
      recorded.queries.push(q);
      recorded.calls += 1;
      const answer = resolver(q, recorded.calls);
      return answer instanceof Response ? answer : HttpResponse.json(answer);
    }),
  );
  return recorded;
}

export type ActionCall = {
  id: string;
  action: ReservationAction;
  /** Parsed JSON body, `undefined` when the request had none. */
  body: ReservationActionBody | undefined;
};

type ActionAnswer = ReservationItem | Response;
/** May return a promise, to hold a response back (e.g. to read the optimistic state). */
export type ActionResolver = (call: ActionCall, n: number) => ActionAnswer | Promise<ActionAnswer>;

/** Default: the item with the status the action leads to (contract table). */
const defaultActionResolver: ActionResolver = ({ id, action }) =>
  reservationItem({ id, status: ACTION_TARGET_STATUS[action] });

/**
 * Answers `POST /reservations/{id}/{action}`. `resolver(call, n)` runs once per request (n is
 * 1-based) and may return a `Response` for errors, or a promise of either.
 * `calls` lists every `{ id, action, body }` received, in order.
 */
export function mockReservationAction(resolver: ActionResolver = defaultActionResolver) {
  const calls: ActionCall[] = [];
  server.use(
    http.post(RESERVATION_URLS.actionPattern, async ({ request, params }) => {
      const text = await request.text();
      const call: ActionCall = {
        id: String(params.id),
        action: String(params.action) as ReservationAction,
        body: text === "" ? undefined : (JSON.parse(text) as ReservationActionBody),
      };
      calls.push(call);
      const answer = await resolver(call, calls.length);
      return answer instanceof Response ? answer : HttpResponse.json(answer);
    }),
  );
  return calls;
}

let createdCounter = 0;

/**
 * The `ReservationItem` the server answers `POST /reservations` with (201), built from the request
 * body: source `MANAGER`, `CONFIRMED` (`SEATED` for a walk-in, E8-7), one table (the chosen one,
 * or the one the server assigns when none is chosen), 90 minutes long. A walk-in starts now.
 */
export function createdItem(
  body: CreateReservationBody,
  overrides: Partial<ReservationItem> = {},
): ReservationItem {
  createdCounter += 1;
  const startAt = body.startAt ?? new Date().toISOString();
  const chosen = body.tableIds?.[0];
  return {
    id: `eeeeeeee-0000-4000-8000-${String(createdCounter).padStart(12, "0")}`,
    code: "N3WR5V",
    status: body.walkIn ? "SEATED" : "CONFIRMED",
    source: "MANAGER",
    partySize: body.partySize,
    startAt,
    endAt: new Date(new Date(startAt).getTime() + 90 * 60_000).toISOString(),
    guest: {
      fullName: body.guest.fullName ?? "",
      email: body.guest.email ?? null,
      phone: body.guest.phone ?? null,
    },
    tables: [
      chosen === undefined
        ? { id: "bbbbbbbb-0000-4000-8000-000000000001", label: "T1" }
        : { id: chosen, label: "T1" },
    ],
    guestNotes: body.guestNotes ?? null,
    internalNotes: body.internalNotes ?? null,
    version: 1,
    ...overrides,
  };
}

type CreateAnswer = ReservationItem | Response;
/** May return a promise, to hold the response back (e.g. to read the pending state). */
export type CreateResolver = (
  body: CreateReservationBody,
  n: number,
) => CreateAnswer | Promise<CreateAnswer>;

/**
 * Answers `POST /reservations`. `resolver(body, n)` runs once per request (n is 1-based) and may
 * return an item (sent as 201), a `Response` (e.g. `problem(409, "SLOT_TAKEN")`) or a promise of
 * either; the default is `createdItem(body)`. Returns the list of every request body received, in
 * order.
 */
export function mockCreateReservation(
  resolver: CreateResolver = (body) => createdItem(body),
): CreateReservationBody[] {
  const bodies: CreateReservationBody[] = [];
  server.use(
    http.post(RESERVATION_URLS.create, async ({ request }) => {
      bodies.push((await request.json()) as CreateReservationBody);
      const answer = await resolver(bodies[bodies.length - 1], bodies.length);
      return answer instanceof Response ? answer : HttpResponse.json(answer, { status: 201 });
    }),
  );
  return bodies;
}

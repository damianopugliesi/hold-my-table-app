/**
 * Task 04-02, AC 4 and 5. Contract: docs/api-contract/openapi.yaml (`listManagerReservations`,
 * `applyReservationAction`, `getTodayDashboard`). Hooks need only a QueryClientProvider.
 *
 * Assumed API of './api':
 *  - `useReservationByCode(code: string)`: `useQuery` on `['reservations','byCode',code]`.
 *    `data` is the `ReservationItem`, or `null` when no item has exactly that `code` (a
 *    successful query, not an error). Seeded (`initialData`) from the items of
 *    `['dashboard','today']` when one has that code: then no request is made on mount.
 *    Otherwise `GET /reservations?q=<code>` once; only the item whose `code` equals the param is
 *    kept (`K7M2QXA` does not answer a search for `K7M2QX`).
 *  - `useReservationAction()`: `useMutation`, variables `{ id, code, action, reason?, notifyGuest? }`
 *    (`action` is the path segment, e.g. "no-show"); `POST /reservations/{id}/{action}` with a
 *    body holding only the given fields of `ReservationActionRequest`. Optimistic status in
 *    `['dashboard','today']` (with `pending` / `seated` of that shift) and in the byCode cache;
 *    restored on error; the server item replaces the cached one on success; settled: invalidate
 *    `['dashboard']`, `['reservations']`, `['calendar']`. Failures: `ApiProblemError`; a rejected
 *    fetch is any other error.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { ApiProblemError } from "@/features/setup/apiProblem";
import { useTodayDashboard } from "@/features/today/api";
import { problem } from "@/test/problem";
import { createQueryWrapper } from "@/test/queryWrapper";
import {
  ACTION_TARGET_STATUS,
  createdItem,
  dashboardBody,
  dashboardShift,
  mockCreateReservation,
  mockDashboard,
  mockReservationAction,
  mockReservationSearch,
  reservationItem,
  type CreateReservationBody,
  type DashboardBody,
  type ReservationAction,
  type ReservationItem,
  type ReservationStatus,
} from "@/test/reservationHandlers";
import { settle } from "@/test/act";

import { useCreateReservation, useReservationAction, useReservationByCode } from "./api";

const DASHBOARD_KEY = ["dashboard", "today"];
const byCodeKey = (code: string) => ["reservations", "byCode", code];
const CODE = "K7M2QX";

const isInvalidated = (client: QueryClient, key: unknown[]) =>
  client.getQueryState(key)?.isInvalidated === true;

describe("useReservationByCode", () => {
  async function setup(code: string, dashboard?: DashboardBody) {
    const { client, Wrapper } = createQueryWrapper();
    if (dashboard) client.setQueryData(DASHBOARD_KEY, dashboard);
    const view = await renderHook(() => useReservationByCode(code), { wrapper: Wrapper });
    return { client, ...view };
  }

  it("is seeded from the dashboard cache and makes no request", async () => {
    const search = mockReservationSearch();
    const target = reservationItem({ id: "11111111-0000-4000-8000-000000000002", code: CODE });
    const dashboard = dashboardBody({
      shifts: [
        dashboardShift({ shiftId: null }, [reservationItem()]),
        dashboardShift({}, [reservationItem({ id: "x", code: "ABCDEF" }), target]),
      ],
    });
    const { client, result, unmount } = await setup(CODE, dashboard);

    expect(result.current.data).toEqual(target);
    await settle();
    expect(search.calls).toBe(0);
    expect(result.current.data).toEqual(target);
    expect(client.getQueryData(byCodeKey(CODE))).toEqual(target);
    await unmount();
    client.clear();
  });

  it("asks GET /reservations?q=<code> once when the dashboard does not have it", async () => {
    const item = reservationItem({ code: CODE });
    const search = mockReservationSearch(() => ({ items: [item] }));
    const { client, result, unmount } = await setup(
      CODE,
      dashboardBody({}, [reservationItem({ code: "ABCDEF" })]),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await settle();
    expect(search.queries).toEqual([CODE]);
    expect(result.current.data).toEqual(item);
    expect(client.getQueryData(byCodeKey(CODE))).toEqual(item);
    await unmount();
    client.clear();
  });

  it("asks once when the dashboard is not cached at all", async () => {
    const search = mockReservationSearch(() => ({ items: [reservationItem({ code: CODE })] }));
    const { client, result, unmount } = await setup(CODE);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await settle();
    expect(search.queries).toEqual([CODE]);
    await unmount();
    client.clear();
  });

  it("keeps only the item whose code matches exactly", async () => {
    const exact = reservationItem({ id: "22222222-0000-4000-8000-000000000001", code: CODE });
    mockReservationSearch(() => ({
      items: [
        reservationItem({ id: "22222222-0000-4000-8000-000000000002", code: `${CODE}A` }),
        exact,
      ],
    }));
    const { client, result, unmount } = await setup(CODE);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(exact);
    await unmount();
    client.clear();
  });

  it("a partial match is not accepted: a not-found result (null data), not an error", async () => {
    mockReservationSearch(() => ({ items: [reservationItem({ code: `${CODE}A` })] }));
    const { client, result, unmount } = await setup(CODE);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
    await unmount();
    client.clear();
  });

  it("an empty page is a not-found result", async () => {
    mockReservationSearch(() => ({ items: [] }));
    const { client, result, unmount } = await setup(CODE);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    await unmount();
    client.clear();
  });

  it("a server error is an ApiProblemError", async () => {
    mockReservationSearch(() => problem(500, "INTERNAL_ERROR"));
    const { client, result, unmount } = await setup(CODE);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiProblemError);
    expect((result.current.error as ApiProblemError).status).toBe(500);
    await unmount();
    client.clear();
  });

  it("a rejected fetch is an error that is not an ApiProblemError", async () => {
    mockReservationSearch(() => HttpResponse.error());
    const { client, result, unmount } = await setup(CODE);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).not.toBeInstanceOf(ApiProblemError);
    await unmount();
    client.clear();
  });
});

describe("useReservationAction", () => {
  const PENDING = reservationItem({
    id: "33333333-0000-4000-8000-000000000001",
    code: "PEND22",
    status: "PENDING",
    startAt: "2026-12-03T19:00:00Z",
  });
  const CONFIRMED = reservationItem({
    id: "33333333-0000-4000-8000-000000000002",
    code: CODE,
    status: "CONFIRMED",
    startAt: "2026-12-03T19:30:00Z",
  });
  const SEATED = reservationItem({
    id: "33333333-0000-4000-8000-000000000003",
    code: "SEAT22",
    status: "SEATED",
    startAt: "2026-12-03T18:30:00Z",
  });
  const NO_SHOW = reservationItem({
    id: "33333333-0000-4000-8000-000000000004",
    code: "NOSH22",
    status: "NO_SHOW",
    startAt: "2026-12-03T18:00:00Z",
  });
  const OTHER = reservationItem({
    id: "33333333-0000-4000-8000-000000000005",
    code: "OTHR22",
    status: "CONFIRMED",
    startAt: "2026-12-03T20:00:00Z",
  });
  const dinnerItems = [PENDING, CONFIRMED, SEATED, NO_SHOW];
  const dashboard = () =>
    dashboardBody({
      shifts: [dashboardShift({}, dinnerItems), dashboardShift({ shiftId: null }, [OTHER])],
    });

  async function setup() {
    const { client, Wrapper } = createQueryWrapper();
    client.setQueryData(DASHBOARD_KEY, dashboard());
    for (const i of [...dinnerItems, OTHER]) client.setQueryData(byCodeKey(i.code), i);
    client.setQueryData(["reservations", "list", {}], { items: [] });
    client.setQueryData(["calendar", "2026-12"], { month: "2026-12", days: [] });
    const view = await renderHook(() => useReservationAction(), { wrapper: Wrapper });
    const fire = (vars: Parameters<typeof view.result.current.mutate>[0]) =>
      act(async () => {
        view.result.current.mutate(vars);
      });
    const dash = () => client.getQueryData<DashboardBody>(DASHBOARD_KEY)!;
    const shift = (n: number) => dash().shifts[n];
    const statusOf = (code: string) =>
      client.getQueryData<ReservationItem>(byCodeKey(code))?.status;
    const dashStatus = (id: string) =>
      dash()
        .shifts.flatMap((s) => s.items)
        .find((i) => i.id === id)?.status;
    return { client, ...view, fire, dash, shift, statusOf, dashStatus };
  }

  function hold() {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    return { gate, release };
  }

  // [action, item, counter deltas { pending, seated }] from the contract table.
  const CASES: [ReservationAction, ReservationItem, { pending: number; seated: number }][] = [
    ["confirm", PENDING, { pending: -1, seated: 0 }],
    ["reject", PENDING, { pending: -1, seated: 0 }],
    ["seat", CONFIRMED, { pending: 0, seated: 1 }],
    ["unseat", SEATED, { pending: 0, seated: -1 }],
    ["complete", SEATED, { pending: 0, seated: -1 }],
    ["no-show", CONFIRMED, { pending: 0, seated: 0 }],
    ["cancel", CONFIRMED, { pending: 0, seated: 0 }],
    ["seat", NO_SHOW, { pending: 0, seated: 1 }],
  ];

  it.each(CASES)(
    "%s: the new status and the counters are in both caches before the response",
    async (action, target, delta) => {
      const { gate, release } = hold();
      const calls = mockReservationAction(async ({ id }) => {
        await gate;
        return reservationItem({ id, status: ACTION_TARGET_STATUS[action] });
      });
      const t = await setup();
      const before = t.shift(0);
      await t.fire({ id: target.id, code: target.code, action });

      await waitFor(() => expect(calls).toHaveLength(1));
      const expected: ReservationStatus = ACTION_TARGET_STATUS[action];
      expect(t.dashStatus(target.id)).toBe(expected);
      expect(t.statusOf(target.code)).toBe(expected);
      expect(t.shift(0).pending).toBe(before.pending + delta.pending);
      expect(t.shift(0).seated).toBe(before.seated + delta.seated);
      // Nothing else moves: same totals, other shift and other items untouched.
      expect(t.shift(0).reservations).toBe(before.reservations);
      expect(t.shift(0).covers).toBe(before.covers);
      expect(t.dashStatus(OTHER.id)).toBe("CONFIRMED");
      expect(t.shift(1)).toEqual(dashboard().shifts[1]);
      expect(t.statusOf(OTHER.code)).toBe("CONFIRMED");
      expect(t.result.current.isPending).toBe(true);

      release();
      await waitFor(() => expect(t.result.current.isSuccess).toBe(true));
      await t.unmount();
      t.client.clear();
    },
  );

  it("posts to /reservations/{id}/{action}", async () => {
    const calls = mockReservationAction();
    const t = await setup();
    await t.fire({ id: NO_SHOW.id, code: NO_SHOW.code, action: "seat" });
    await waitFor(() => expect(t.result.current.isSuccess).toBe(true));
    expect(calls.map(({ id, action }) => ({ id, action }))).toEqual([
      { id: NO_SHOW.id, action: "seat" },
    ]);
    await t.unmount();
    t.client.clear();
  });

  it("success: stores the server item in both caches and invalidates the three keys", async () => {
    const serverItem = reservationItem({
      id: CONFIRMED.id,
      code: CONFIRMED.code,
      status: "SEATED",
      version: 7,
      internalNotes: "from the server",
    });
    mockReservationAction(() => serverItem);
    const t = await setup();
    await t.fire({ id: CONFIRMED.id, code: CONFIRMED.code, action: "seat" });
    await waitFor(() => expect(t.result.current.isSuccess).toBe(true));

    expect(t.client.getQueryData(byCodeKey(CONFIRMED.code))).toEqual(serverItem);
    expect(
      t
        .dash()
        .shifts.flatMap((s) => s.items)
        .find((i) => i.id === CONFIRMED.id),
    ).toEqual(serverItem);
    expect(isInvalidated(t.client, DASHBOARD_KEY)).toBe(true);
    expect(isInvalidated(t.client, ["reservations", "list", {}])).toBe(true);
    expect(isInvalidated(t.client, ["calendar", "2026-12"])).toBe(true);
    await t.unmount();
    t.client.clear();
  });

  it("works when the dashboard is not cached: only the byCode item changes", async () => {
    const { gate, release } = hold();
    const calls = mockReservationAction(async ({ id }) => {
      await gate;
      return reservationItem({ id, code: CONFIRMED.code, status: "CANCELLED_BY_RESTAURANT" });
    });
    const { client, Wrapper } = createQueryWrapper();
    client.setQueryData(byCodeKey(CONFIRMED.code), CONFIRMED);
    const { result, unmount } = await renderHook(() => useReservationAction(), {
      wrapper: Wrapper,
    });
    await act(async () => {
      result.current.mutate({ id: CONFIRMED.id, code: CONFIRMED.code, action: "cancel" });
    });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(client.getQueryData<ReservationItem>(byCodeKey(CONFIRMED.code))?.status).toBe(
      "CANCELLED_BY_RESTAURANT",
    );
    expect(client.getQueryData(DASHBOARD_KEY)).toBeUndefined();
    release();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await unmount();
    client.clear();
  });

  describe("failures restore status and counters", () => {
    const FAILURES: [string, () => Response, number | null, string | null][] = [
      [
        "409 INVALID_STATE_TRANSITION",
        () => problem(409, "INVALID_STATE_TRANSITION"),
        409,
        "INVALID_STATE_TRANSITION",
      ],
      ["404 NOT_FOUND", () => problem(404, "NOT_FOUND"), 404, "NOT_FOUND"],
      ["500", () => problem(500, "INTERNAL_ERROR"), 500, "INTERNAL_ERROR"],
      ["network error", () => HttpResponse.error(), null, null],
    ];

    it.each(FAILURES)("%s", async (_name, answer, status, code) => {
      const { gate, release } = hold();
      mockReservationAction(async () => {
        await gate;
        return answer();
      });
      const t = await setup();
      const dashBefore = dashboard();
      await t.fire({ id: PENDING.id, code: PENDING.code, action: "confirm" });
      await waitFor(() => expect(t.statusOf(PENDING.code)).toBe("CONFIRMED"));
      expect(t.shift(0).pending).toBe(dashBefore.shifts[0].pending - 1);

      release();
      await waitFor(() => expect(t.result.current.isError).toBe(true));

      expect(t.statusOf(PENDING.code)).toBe("PENDING");
      expect(t.dashStatus(PENDING.id)).toBe("PENDING");
      expect(t.dash()).toEqual(dashBefore);
      expect(t.shift(0).pending).toBe(dashBefore.shifts[0].pending);
      expect(t.shift(0).seated).toBe(dashBefore.shifts[0].seated);
      const error = t.result.current.error;
      if (status === null) {
        expect(error).not.toBeInstanceOf(ApiProblemError);
      } else {
        expect(error).toBeInstanceOf(ApiProblemError);
        expect((error as ApiProblemError).status).toBe(status);
        expect((error as ApiProblemError).code).toBe(code);
      }
      await t.unmount();
      t.client.clear();
    });

    it("restores the seated counter after a failed seat", async () => {
      mockReservationAction(() => problem(409, "INVALID_STATE_TRANSITION"));
      const t = await setup();
      const seatedBefore = t.shift(0).seated;
      await t.fire({ id: CONFIRMED.id, code: CONFIRMED.code, action: "seat" });
      await waitFor(() => expect(t.result.current.isError).toBe(true));
      expect(t.shift(0).seated).toBe(seatedBefore);
      expect(t.dashStatus(CONFIRMED.id)).toBe("CONFIRMED");
      expect(t.statusOf(CONFIRMED.code)).toBe("CONFIRMED");
      await t.unmount();
      t.client.clear();
    });

    it("still invalidates the three keys so the screen refetches the truth", async () => {
      mockReservationAction(() => problem(409, "INVALID_STATE_TRANSITION"));
      const t = await setup();
      await t.fire({ id: PENDING.id, code: PENDING.code, action: "reject" });
      await waitFor(() => expect(t.result.current.isError).toBe(true));
      expect(isInvalidated(t.client, DASHBOARD_KEY)).toBe(true);
      expect(isInvalidated(t.client, ["reservations", "list", {}])).toBe(true);
      expect(isInvalidated(t.client, ["calendar", "2026-12"])).toBe(true);
      await t.unmount();
      t.client.clear();
    });
  });

  describe("request body", () => {
    async function run(vars: { reason?: string; notifyGuest?: boolean }) {
      const calls = mockReservationAction();
      const t = await setup();
      await t.fire({ id: PENDING.id, code: PENDING.code, action: "reject", ...vars });
      await waitFor(() => expect(t.result.current.isSuccess).toBe(true));
      await t.unmount();
      t.client.clear();
      return calls[0].body ?? {};
    }

    it("holds only the given fields: none", async () => {
      expect(await run({})).toEqual({});
    });

    it("holds only the given fields: reason", async () => {
      expect(await run({ reason: "Siamo al completo" })).toEqual({ reason: "Siamo al completo" });
    });

    it("holds only the given fields: notifyGuest, false included", async () => {
      expect(await run({ notifyGuest: false })).toEqual({ notifyGuest: false });
    });

    it("holds both fields when both are given, and never id, code or action", async () => {
      const body = await run({ reason: "Chiuso", notifyGuest: true });
      expect(body).toEqual({ reason: "Chiuso", notifyGuest: true });
    });
  });
});

/**
 * Task 05-02, AC 1, 2 and 4. Contract: `createManagerReservation` (docs/api-contract/openapi.yaml).
 *
 * Assumed API of './api': `useCreateReservation()`: `useMutation`, variables = the
 * `ManagerCreateReservationRequest` body (as built by `toCreateRequest`), sent as is to
 * `POST /reservations`. Not optimistic. Resolves with the `ReservationItem`; on success writes it
 * to `['reservations','byCode',item.code]` and invalidates `['dashboard']`, `['reservations']`,
 * `['calendar']`. A non-2xx is thrown as `ApiProblemError`, a rejected fetch as any other error,
 * and no cache is touched.
 */
describe("useCreateReservation", () => {
  const BOOKING: CreateReservationBody = {
    startAt: "2026-12-10T19:30:00+01:00",
    partySize: 4,
    guest: { fullName: "Anna Verdi", email: null, phone: "+393331234567" },
    preferredArea: "INDOOR",
    walkIn: false,
    force: false,
    guestNotes: "Birthday",
    internalNotes: null,
    locale: "it",
  };
  const WALK_IN: CreateReservationBody = {
    partySize: 2,
    guest: { fullName: "Luca", email: null, phone: null },
    preferredArea: null,
    tableIds: ["bbbbbbbb-0000-4000-8000-000000000009"],
    walkIn: true,
    force: false,
    guestNotes: null,
    internalNotes: null,
    locale: "en",
  };

  async function setup() {
    const { client, Wrapper } = createQueryWrapper();
    const view = await renderHook(
      () => ({ create: useCreateReservation(), dashboard: useTodayDashboard() }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(view.result.current.dashboard.isSuccess).toBe(true));
    const fire = (vars: CreateReservationBody) =>
      act(async () => {
        view.result.current.create.mutate(vars);
      });
    return { client, ...view, fire };
  }

  it("sends one request per mutate with the body exactly as given", async () => {
    mockDashboard();
    const bodies = mockCreateReservation();
    const t = await setup();
    await t.fire(BOOKING);
    await waitFor(() => expect(t.result.current.create.isSuccess).toBe(true));
    await settle();
    expect(bodies).toEqual([BOOKING]);
    await t.fire(WALK_IN);
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toEqual(WALK_IN);
    expect(bodies[1]).not.toHaveProperty("startAt");
    await t.unmount();
    t.client.clear();
  });

  it("resolves with the server item", async () => {
    mockDashboard();
    const item = createdItem(BOOKING, { code: "SRV123" });
    mockCreateReservation(() => item);
    const t = await setup();
    await t.fire(BOOKING);
    await waitFor(() => expect(t.result.current.create.isSuccess).toBe(true));
    expect(t.result.current.create.data).toEqual(item);
    await t.unmount();
    t.client.clear();
  });

  it("is not optimistic: nothing is cached while the request is pending", async () => {
    mockDashboard();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const bodies = mockCreateReservation(async (body) => {
      await gate;
      return createdItem(body, { code: "HELD12" });
    });
    const t = await setup();
    await t.fire(BOOKING);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(t.result.current.create.isPending).toBe(true);
    expect(t.client.getQueryData(byCodeKey("HELD12"))).toBeUndefined();
    release();
    await waitFor(() => expect(t.result.current.create.isSuccess).toBe(true));
    await t.unmount();
    t.client.clear();
  });

  it("after 201 the detail query of the new code has the item and makes no request", async () => {
    mockDashboard();
    const item = createdItem(BOOKING, { code: "NEW777" });
    mockCreateReservation(() => item);
    const search = mockReservationSearch();
    const t = await setup();
    await t.fire(BOOKING);
    await waitFor(() => expect(t.result.current.create.isSuccess).toBe(true));
    expect(t.client.getQueryData(byCodeKey("NEW777"))).toEqual(item);

    const detail = await renderHook(() => useReservationByCode("NEW777"), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={t.client}>{children}</QueryClientProvider>
      ),
    });
    expect(detail.result.current.data).toEqual(item);
    await settle();
    expect(search.calls).toBe(0);
    await detail.unmount();
    await t.unmount();
    t.client.clear();
  });

  it("after 201 the dashboard is refetched and the other lists are invalidated", async () => {
    const dashboard = mockDashboard();
    mockCreateReservation();
    const t = await setup();
    t.client.setQueryData(["reservations", "list", {}], { items: [] });
    t.client.setQueryData(["calendar", "2026-12"], { month: "2026-12", days: [] });
    expect(dashboard.n).toBe(1);
    await t.fire(BOOKING);
    await waitFor(() => expect(dashboard.n).toBe(2));
    expect(isInvalidated(t.client, ["reservations", "list", {}])).toBe(true);
    expect(isInvalidated(t.client, ["calendar", "2026-12"])).toBe(true);
    await t.unmount();
    t.client.clear();
  });

  describe("a failure leaves every cache untouched", () => {
    const FAILURES: [string, () => Response, number | null, string | null][] = [
      ["409 SLOT_TAKEN", () => problem(409, "SLOT_TAKEN"), 409, "SLOT_TAKEN"],
      [
        "422 PARTY_SIZE_NOT_ALLOWED",
        () => problem(422, "PARTY_SIZE_NOT_ALLOWED", { minPartySize: 1, maxPartySize: 10 }),
        422,
        "PARTY_SIZE_NOT_ALLOWED",
      ],
      [
        "400 VALIDATION_ERROR",
        () =>
          problem(400, "VALIDATION_ERROR", {
            errors: [{ field: "partySize", message: "Too big" }],
          }),
        400,
        "VALIDATION_ERROR",
      ],
      ["500", () => problem(500, "INTERNAL_ERROR"), 500, "INTERNAL_ERROR"],
      ["network error", () => HttpResponse.error(), null, null],
    ];

    it.each(FAILURES)("%s", async (_name, answer, status, code) => {
      const dashboard = mockDashboard();
      mockCreateReservation(() => answer());
      const t = await setup();
      const listKey = ["reservations", "list", {}];
      const calendarKey = ["calendar", "2026-12"];
      const listData = { items: [reservationItem()] };
      const calendarData = { month: "2026-12", days: [] };
      t.client.setQueryData(listKey, listData);
      t.client.setQueryData(calendarKey, calendarData);
      t.client.setQueryData(byCodeKey(CODE), reservationItem({ code: CODE }));
      const dashBefore = t.client.getQueryData(DASHBOARD_KEY);
      const cacheBefore = t.client
        .getQueryCache()
        .getAll()
        .map((q) => [q.queryKey, q.state.data]);

      await t.fire(BOOKING);
      await waitFor(() => expect(t.result.current.create.isError).toBe(true));
      await settle();

      expect(t.client.getQueryData(DASHBOARD_KEY)).toEqual(dashBefore);
      expect(t.client.getQueryData(listKey)).toEqual(listData);
      expect(t.client.getQueryData(calendarKey)).toEqual(calendarData);
      expect(
        t.client
          .getQueryCache()
          .getAll()
          .map((q) => [q.queryKey, q.state.data]),
      ).toEqual(cacheBefore);
      expect(isInvalidated(t.client, DASHBOARD_KEY)).toBe(false);
      expect(isInvalidated(t.client, listKey)).toBe(false);
      expect(isInvalidated(t.client, calendarKey)).toBe(false);
      expect(dashboard.n).toBe(1);
      const error = t.result.current.create.error;
      if (status === null) {
        expect(error).not.toBeInstanceOf(ApiProblemError);
      } else {
        expect(error).toBeInstanceOf(ApiProblemError);
        expect((error as ApiProblemError).status).toBe(status);
        expect((error as ApiProblemError).code).toBe(code);
      }
      await t.unmount();
      t.client.clear();
    });
  });
});

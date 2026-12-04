/** Checks the reservations test helper itself: factories, handlers, recording, resolvers. */
import { problem } from "./problem";
import {
  ACTION_TARGET_STATUS,
  RESERVATION_URLS,
  dashboardBody,
  dashboardShift,
  mockDashboard,
  mockReservationAction,
  mockReservationSearch,
  reservationItem,
} from "./reservationHandlers";

const json = (res: Response) => res.json() as Promise<Record<string, unknown>>;
const post = (url: string, body?: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("reservationHandlers factories", () => {
  it("reservationItem has every required field and takes overrides", () => {
    const item = reservationItem({ status: "PENDING", partySize: 4 });
    expect(item).toMatchObject({
      status: "PENDING",
      partySize: 4,
      code: "K7MPQ2",
      source: "WIDGET",
    });
    expect(item.code).toMatch(/^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{6}$/);
    expect(Object.keys(item)).toEqual(
      expect.arrayContaining([
        "id",
        "code",
        "status",
        "source",
        "partySize",
        "startAt",
        "endAt",
        "guest",
        "tables",
        "version",
      ]),
    );
  });

  it("dashboardShift derives the counters from the items unless overridden", () => {
    const items = [
      reservationItem({ id: "a", status: "PENDING", partySize: 2 }),
      reservationItem({ id: "b", status: "SEATED", partySize: 3 }),
      reservationItem({ id: "c", status: "CONFIRMED", partySize: 4 }),
    ];
    expect(dashboardShift({}, items)).toMatchObject({
      reservations: 3,
      covers: 9,
      pending: 1,
      seated: 1,
      items,
    });
    expect(dashboardShift({ pending: 7 }, items).pending).toBe(7);
    expect(dashboardShift().items).toEqual([]);
  });

  it("dashboardBody wraps one shift with the items and takes overrides", () => {
    const items = [reservationItem()];
    const body = dashboardBody({ timezone: "America/New_York" }, items);
    expect(body.timezone).toBe("America/New_York");
    expect(body.shifts).toHaveLength(1);
    expect(body.shifts[0].items).toEqual(items);
    expect(dashboardBody({ shifts: [] }).shifts).toEqual([]);
  });
});

describe("mockDashboard", () => {
  it("serves the body and counts the calls", async () => {
    const body = dashboardBody({}, [reservationItem()]);
    const calls = mockDashboard(body);
    expect(await json(await fetch(RESERVATION_URLS.dashboard))).toEqual(body);
    await fetch(RESERVATION_URLS.dashboard);
    expect(calls.n).toBe(2);
  });

  it("runs the resolver per call, with the call number, and passes a Response through", async () => {
    const calls = mockDashboard((n) =>
      n === 1 ? dashboardBody({ date: "2026-12-01" }) : problem(500, "INTERNAL_ERROR"),
    );
    expect((await json(await fetch(RESERVATION_URLS.dashboard))).date).toBe("2026-12-01");
    const failed = await fetch(RESERVATION_URLS.dashboard);
    expect(failed.status).toBe(500);
    expect((await json(failed)).code).toBe("INTERNAL_ERROR");
    expect(calls.n).toBe(2);
  });
});

describe("mockReservationSearch", () => {
  it("records every q and answers through the resolver", async () => {
    const rec = mockReservationSearch((q) => ({
      items: q === "K7MPQ2" ? [reservationItem()] : [],
      nextCursor: null,
    }));
    const hit = await json(await fetch(`${RESERVATION_URLS.search}?q=K7MPQ2`));
    expect(hit.items).toHaveLength(1);
    const miss = await json(await fetch(`${RESERVATION_URLS.search}?q=ZZZZZZ&limit=5`));
    expect(miss.items).toEqual([]);
    await fetch(RESERVATION_URLS.search);
    expect(rec.queries).toEqual(["K7MPQ2", "ZZZZZZ", ""]);
    expect(rec.calls).toBe(3);
  });

  it("passes an error Response through", async () => {
    mockReservationSearch(() => problem(400, "VALIDATION_ERROR"));
    expect((await fetch(`${RESERVATION_URLS.search}?q=x`)).status).toBe(400);
  });
});

describe("mockReservationAction", () => {
  it("records id, action and body, and defaults to the contract's target status", async () => {
    const calls = mockReservationAction();
    const a = await json(
      await post(RESERVATION_URLS.action("id-1", "confirm"), { reason: "ok", notifyGuest: false }),
    );
    const b = await json(await post(RESERVATION_URLS.action("id-2", "no-show")));
    expect(a).toMatchObject({ id: "id-1", status: ACTION_TARGET_STATUS.confirm });
    expect(b).toMatchObject({ id: "id-2", status: "NO_SHOW" });
    expect(calls).toEqual([
      { id: "id-1", action: "confirm", body: { reason: "ok", notifyGuest: false } },
      { id: "id-2", action: "no-show", body: undefined },
    ]);
  });

  it("runs the resolver once per call with its number and can fail one call only", async () => {
    const calls = mockReservationAction((call, n) =>
      n === 1
        ? problem(409, "INVALID_STATE_TRANSITION")
        : reservationItem({ id: call.id, status: "SEATED", version: n }),
    );
    const first = await post(RESERVATION_URLS.action("id-1", "seat"));
    expect(first.status).toBe(409);
    expect((await json(first)).code).toBe("INVALID_STATE_TRANSITION");
    const second = await json(await post(RESERVATION_URLS.action("id-1", "seat")));
    expect(second).toMatchObject({ status: "SEATED", version: 2 });
    expect(calls).toHaveLength(2);
  });

  it("waits for a resolver that returns a promise before answering", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockReservationAction(async ({ id }) => {
      await gate;
      return reservationItem({ id, status: "SEATED" });
    });
    let answered = false;
    const pending = post(RESERVATION_URLS.action("id-1", "seat")).then((res) => {
      answered = true;
      return res;
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(answered).toBe(false);
    release();
    expect(await json(await pending)).toMatchObject({ id: "id-1", status: "SEATED" });
  });

  it("maps every action to the status of the contract table", () => {
    expect(ACTION_TARGET_STATUS).toEqual({
      confirm: "CONFIRMED",
      reject: "REJECTED",
      seat: "SEATED",
      unseat: "CONFIRMED",
      complete: "COMPLETED",
      "no-show": "NO_SHOW",
      cancel: "CANCELLED_BY_RESTAURANT",
    });
  });
});

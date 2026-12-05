/** Checks the reservations test helper itself: factories, handlers, recording, resolvers. */
import { problem } from "./problem";
import {
  ACTION_TARGET_STATUS,
  RESERVATION_URLS,
  dashboardBody,
  dashboardShift,
  createdItem,
  mockCreateReservation,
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

describe("createdItem", () => {
  const booking = {
    startAt: "2026-12-11T18:00:00Z",
    partySize: 3,
    guest: { fullName: "Anna Verdi", phone: "+393478124590" },
    walkIn: false,
    force: false,
  };

  it("builds a CONFIRMED MANAGER item with one table from a booking body", () => {
    expect(createdItem(booking)).toMatchObject({
      source: "MANAGER",
      status: "CONFIRMED",
      partySize: 3,
      startAt: "2026-12-11T18:00:00Z",
      endAt: "2026-12-11T19:30:00.000Z",
      guest: { fullName: "Anna Verdi", phone: "+393478124590", email: null },
      guestNotes: null,
      version: 1,
    });
    expect(createdItem(booking).tables).toHaveLength(1);
  });

  it("is SEATED for a walk-in, starts now and keeps the chosen table", () => {
    const item = createdItem({
      partySize: 2,
      guest: { phone: "+393478124590" },
      walkIn: true,
      force: false,
      tableIds: ["bbbbbbbb-0000-4000-8000-0000000000aa"],
    });
    expect(item.status).toBe("SEATED");
    expect(Math.abs(new Date(item.startAt).getTime() - Date.now())).toBeLessThan(60_000);
    expect(item.tables[0].id).toBe("bbbbbbbb-0000-4000-8000-0000000000aa");
  });

  it("gives every item its own id", () => {
    expect(createdItem(booking).id).not.toBe(createdItem(booking).id);
  });
});

describe("mockCreateReservation", () => {
  const body = (partySize: number) => ({
    startAt: "2026-12-11T18:00:00Z",
    partySize,
    guest: { fullName: "Anna Verdi" },
    walkIn: false,
    force: false,
  });

  it("records every body and answers 201 with createdItem by default", async () => {
    const bodies = mockCreateReservation();
    const res = await post(RESERVATION_URLS.create, body(2));
    expect(res.status).toBe(201);
    expect(await json(res)).toMatchObject({ source: "MANAGER", status: "CONFIRMED", partySize: 2 });
    await post(RESERVATION_URLS.create, body(5));
    expect(bodies.map((b) => b.partySize)).toEqual([2, 5]);
  });

  it("runs the resolver per call: an item, a problem, then a held response", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const bodies = mockCreateReservation(async (b, n) => {
      if (n === 1) return problem(409, "SLOT_TAKEN");
      if (n === 2) return createdItem(b, { code: "ZZZZZZ" });
      await gate;
      return createdItem(b);
    });
    const first = await post(RESERVATION_URLS.create, body(2));
    expect(first.status).toBe(409);
    expect((await json(first)).code).toBe("SLOT_TAKEN");
    expect(await json(await post(RESERVATION_URLS.create, body(2)))).toMatchObject({
      code: "ZZZZZZ",
    });
    let answered = false;
    const pending = post(RESERVATION_URLS.create, body(2)).then((res) => {
      answered = true;
      return res;
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(answered).toBe(false);
    release();
    expect((await pending).status).toBe(201);
    expect(bodies).toHaveLength(3);
  });
});

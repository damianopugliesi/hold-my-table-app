/** Checks the setup test helper itself: fixtures, handlers, recording, `/me` with a role. */
import { server } from "./server";
import {
  RESTAURANT_ID,
  areaFixture,
  counterAreaFixture,
  areaShift,
  fixedShift,
  midnightShift,
  outdoorAreaFixture,
  rollingShift,
  intercept,
  bookingSettingsFixture,
  meBodyWithRole,
  mockMeWithRole,
  mockSetupApi,
  onboardingCompleteFixture,
  onboardingFixture,
  onboardingPublishedFixture,
  restaurantFixture,
  SETUP_URLS,
  shiftFixture,
  tableFixture,
} from "./setupHandlers";
import { problem } from "./problem";
import { ME_URL, mockMe } from "./sessionHandlers";

const json = (res: Response) => res.json() as Promise<Record<string, unknown>>;
const send = (method: string, url: string, body?: unknown) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("setupHandlers", () => {
  afterEach(() => server.resetHandlers());

  it("meBodyWithRole: one membership with the role, several with distinct restaurants", () => {
    expect(meBodyWithRole("STAFF").memberships).toEqual([
      expect.objectContaining({ restaurantId: RESTAURANT_ID, role: "STAFF" }),
    ]);
    const two = meBodyWithRole(["MANAGER", "OWNER"]).memberships;
    expect(two.map((m) => m.role)).toEqual(["MANAGER", "OWNER"]);
    expect(new Set(two.map((m) => m.restaurantId)).size).toBe(2);
  });

  it("mockMeWithRole answers /me and counts the calls", async () => {
    const calls = mockMeWithRole("MANAGER");
    const body = await json(await fetch(ME_URL));
    expect(body.memberships).toEqual([expect.objectContaining({ role: "MANAGER" })]);
    expect(calls.n).toBe(1);
  });

  it("serves every GET with the fixtures", async () => {
    mockSetupApi();
    expect(await json(await fetch(SETUP_URLS.restaurant))).toEqual(restaurantFixture);
    expect(await json(await fetch(SETUP_URLS.onboarding))).toEqual(onboardingFixture);
    expect(await json(await fetch(SETUP_URLS.bookingSettings))).toEqual(bookingSettingsFixture);
    expect((await (await fetch(SETUP_URLS.areas)).json()) as unknown[]).toContainEqual(areaFixture);
    expect((await (await fetch(SETUP_URLS.tables)).json()) as unknown[]).toContainEqual(
      tableFixture,
    );
    expect((await (await fetch(SETUP_URLS.shifts)).json()) as unknown[]).toContainEqual(
      shiftFixture,
    );
  });

  it("PUT merges the body and bumps the version; the body is recorded", async () => {
    const api = mockSetupApi();
    const res = await send("PUT", SETUP_URLS.restaurant, { name: "New", version: 3 });
    expect(await json(res)).toMatchObject({ name: "New", version: 4, city: "Milano" });
    expect(api.requestsTo("PUT", "/restaurant")[0].body).toEqual({ name: "New", version: 3 });
  });

  it("POST creates, PATCH records body and query (force), DELETE removes", async () => {
    const api = mockSetupApi();
    const created = await json(
      await send("POST", SETUP_URLS.tables, {
        areaId: areaFixture.id,
        label: "T9",
        kind: "TABLE",
        maxSeats: 6,
      }),
    );
    expect(created).toMatchObject({ label: "T9", maxSeats: 6, version: 1 });
    expect(api.state.tables).toHaveLength(3);

    const patched = await json(
      await send("PATCH", `${SETUP_URLS.tables}/${tableFixture.id}?force=true`, {
        active: false,
        version: 1,
      }),
    );
    expect(patched).toMatchObject({ active: false, version: 2 });
    const [patch] = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(patch.query).toEqual({ force: "true" });
    expect(patch.body).toEqual({ active: false, version: 1 });

    const del = await send("DELETE", `${SETUP_URLS.shifts}/${shiftFixture.id}`);
    expect(del.status).toBe(204);
    expect(api.state.shifts).toHaveLength(0);
    expect((await send("DELETE", `${SETUP_URLS.shifts}/${shiftFixture.id}`)).status).toBe(404);
  });

  it("publish marks the restaurant published; options override fixtures; fixtures stay intact", async () => {
    const api = mockSetupApi({ areas: [] });
    expect(await (await fetch(SETUP_URLS.areas)).json()).toEqual([]);
    const res = await json(await send("POST", SETUP_URLS.publish));
    expect(res).toMatchObject({ published: true, missingSteps: [] });
    expect(api.requestsTo("POST", "/restaurant/publish")).toHaveLength(1);
    expect(onboardingFixture.published).toBe(false);
  });
});

describe("intercept", () => {
  it("answers the chosen calls and lets the others fall through to the recording handler", async () => {
    const api = mockSetupApi();
    const url = `${SETUP_URLS.tables}/${tableFixture.id}`;
    const calls = intercept("patch", url, ({ n }) =>
      n === 1 ? problem(409, "TABLE_HAS_FUTURE_RESERVATIONS") : undefined,
    );
    const first = await send("PATCH", url, { active: false, version: 1 });
    expect(first.status).toBe(409);
    const second = await send("PATCH", `${url}?force=true`, { active: false, version: 1 });
    expect(second.status).toBe(200);
    expect(calls.n).toBe(2);
    // The fall-through handler could still read the body and the query of the second call.
    const recorded = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(recorded).toHaveLength(1);
    expect(recorded[0].body).toEqual({ active: false, version: 1 });
    expect(recorded[0].query).toEqual({ force: "true" });
  });
});

describe("onboarding fixtures and the shell handler", () => {
  afterEach(() => server.resetHandlers());

  it("complete is publishable, published is complete and published", () => {
    expect(onboardingCompleteFixture).toMatchObject({
      complete: true,
      published: false,
      missingSteps: [],
    });
    expect(Object.values(onboardingCompleteFixture.steps).every(Boolean)).toBe(true);
    expect(onboardingPublishedFixture).toMatchObject({ complete: true, published: true });
    expect(onboardingPublishedFixture.publishedAt).not.toBeNull();
  });

  it("mockMe also answers GET /restaurant/onboarding with a published restaurant", async () => {
    mockMe();
    const body = await json(await fetch(SETUP_URLS.onboarding));
    expect(body).toMatchObject({ published: true, complete: true });
  });

  it("mockSetupApi after mockMe overrides the onboarding answer", async () => {
    mockMe();
    mockSetupApi({ onboarding: onboardingFixture });
    expect(await json(await fetch(SETUP_URLS.onboarding))).toMatchObject({ published: false });
  });

  it("with record: true the answered requests are logged too, in order", async () => {
    const api = mockSetupApi();
    const url = `${SETUP_URLS.tables}/${tableFixture.id}`;
    intercept(
      "patch",
      url,
      ({ n }) => (n === 1 ? problem(409, "CONCURRENT_MODIFICATION") : undefined),
      { record: true },
    );
    expect((await send("PATCH", url, { label: "A", version: 1 })).status).toBe(409);
    expect((await send("PATCH", url, { label: "A", version: 2 })).status).toBe(200);
    const recorded = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(recorded.map((r) => (r.body as { version: number }).version)).toEqual([1, 2]);
  });
});

describe("shift factories", () => {
  it("rollingShift: active Friday 19:00-21:30 every 30 min, all areas, takes overrides", () => {
    expect(rollingShift()).toMatchObject({
      active: true,
      dayOfWeek: 5,
      start: "19:00",
      lastSeating: "21:30",
      seatingMode: "ROLLING",
      slotInterval: 30,
      areaId: null,
      crossesMidnight: false,
    });
    expect(rollingShift({ dayOfWeek: 2, active: false })).toMatchObject({
      dayOfWeek: 2,
      active: false,
    });
    expect(rollingShift().id).not.toBe(rollingShift().id);
  });

  it("fixedShift: FIXED with the seatings 19:00 and 21:15", () => {
    expect(fixedShift()).toMatchObject({
      seatingMode: "FIXED",
      seatings: ["19:00", "21:15"],
      slotInterval: null,
    });
  });

  it("midnightShift: 22:00 -> 01:00 and crossesMidnight", () => {
    expect(midnightShift()).toMatchObject({
      start: "22:00",
      lastSeating: "01:00",
      crossesMidnight: true,
      seatingMode: "ROLLING",
    });
  });

  it("areaShift: limited to the area; outdoorAreaFixture is an OUTDOOR area with its own id", () => {
    expect(areaShift(areaFixture.id).areaId).toBe(areaFixture.id);
    expect(outdoorAreaFixture.kind).toBe("OUTDOOR");
    expect([areaFixture.id, counterAreaFixture.id]).not.toContain(outdoorAreaFixture.id);
  });

  it("the factory shifts are served by mockSetupApi like any shift", async () => {
    mockSetupApi({
      shifts: [rollingShift(), fixedShift()],
      areas: [areaFixture, outdoorAreaFixture],
    });
    const shifts = (await (await fetch(SETUP_URLS.shifts)).json()) as { seatingMode: string }[];
    expect(shifts.map((s) => s.seatingMode)).toEqual(["ROLLING", "FIXED"]);
    const areas = (await (await fetch(SETUP_URLS.areas)).json()) as { kind: string }[];
    expect(areas.map((a) => a.kind)).toEqual(["INDOOR", "OUTDOOR"]);
  });
});

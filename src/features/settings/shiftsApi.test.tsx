/**
 * Task 03-07: server state of the weekly shifts (docs/tasks/03-setup-07-weekly-shifts.md, chapter 03
 * Shared conventions: Server state). Contract: docs/api-contract/openapi.yaml (Schedule: shifts).
 *
 * Contract of `src/features/settings/shiftsApi.ts` (named exports, TanStack Query + generated
 * `apiClient`; the hooks need only a QueryClientProvider):
 *  - `useShifts()` -> useQuery, key `['shifts']`, `GET /shifts`, staleTime 5 min.
 *  - `useCreateShifts()` -> mutation, variables `{ days: number[], ...fields }` where `fields` is a
 *    CreateShiftRequest without `dayOfWeek`. It sends ONE `POST /shifts` per day, strictly
 *    sequential (the next request starts after the previous answer), in the order of `days`, with
 *    body `{ ...fields, dayOfWeek: day }`. It never stops at a failure and never rejects for one:
 *    it resolves to an array, one entry per day in the same order:
 *      `{ day, status: 'created', shift }` | `{ day, status: 'failed', error }`
 *    (`error` is what the client throws; `problemCode(error)` reads the code).
 *    Invalidation (`['shifts']` and `['restaurant','onboarding']`) happens when at least one day was
 *    created; when every day failed nothing is invalidated.
 *  - `usePatchShift()` -> mutation, variables `{ id, version, ...fields }`; `PATCH /shifts/{id}`
 *    body `{ ...fields, version }` (no `id`). Rejects on failure. Invalidates both keys on success.
 *  - `useDeleteShift()` -> mutation, variables the shift id (string); `DELETE /shifts/{id}`.
 *    Invalidates both keys on success.
 */
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { problemCode } from "@/features/auth/rateLimit";
import { problem } from "@/test/problem";
import { createQueryWrapper } from "@/test/queryWrapper";
import { SETUP_URLS, intercept, mockSetupApi, shiftFixture } from "@/test/setupHandlers";

import { useCreateShifts, useDeleteShift, usePatchShift, useShifts } from "./shiftsApi";

const ONBOARDING_KEY = ["restaurant", "onboarding"];

function seeded() {
  const { client, Wrapper } = createQueryWrapper();
  // No observers for these keys: invalidation shows up as `isInvalidated`.
  client.setQueryData(ONBOARDING_KEY, { complete: false });
  client.setQueryData(["shifts"], [shiftFixture]);
  return { client, Wrapper };
}

const invalidated = (client: QueryClient, key: string[]) =>
  client.getQueryState(key)?.isInvalidated === true;

const fields = {
  areaId: null,
  name: "Brunch",
  start: "11:00",
  lastSeating: "13:30",
  seatingMode: "ROLLING" as const,
  slotInterval: 30,
  active: true,
};

describe("useShifts", () => {
  it("reads GET /shifts under ['shifts']", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useShifts(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([shiftFixture]);
    expect(client.getQueryData(["shifts"])).toEqual([shiftFixture]);
    expect(api.requestsTo("GET", "/shifts")).toHaveLength(1);
  });

  it("keeps the list fresh for 5 minutes: a second mount does not refetch", async () => {
    const api = mockSetupApi();
    const { Wrapper } = createQueryWrapper();
    const first = await renderHook(() => useShifts(), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    const second = await renderHook(() => useShifts(), { wrapper: Wrapper });
    expect(second.result.current.data).toEqual([shiftFixture]);
    expect(api.requestsTo("GET", "/shifts")).toHaveLength(1);
  });

  it("exposes a failed read as an error", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.shifts, () => problem(500, "INTERNAL_ERROR"));
    const { Wrapper } = createQueryWrapper();
    const { result } = await renderHook(() => useShifts(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useCreateShifts", () => {
  it("posts one request per day, in order, same body except dayOfWeek", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => useCreateShifts(), { wrapper: Wrapper });
    let outcome: Awaited<ReturnType<typeof result.current.mutateAsync>> = [];
    await act(async () => {
      outcome = await result.current.mutateAsync({ days: [2, 3, 5], ...fields });
    });
    const posts = api.requestsTo("POST", "/shifts");
    expect(posts.map((p) => p.body)).toEqual([
      { ...fields, dayOfWeek: 2 },
      { ...fields, dayOfWeek: 3 },
      { ...fields, dayOfWeek: 5 },
    ]);
    expect(outcome.map((o) => [o.day, o.status])).toEqual([
      [2, "created"],
      [3, "created"],
      [5, "created"],
    ]);
    const first = outcome[0];
    expect(first.status === "created" && first.shift.dayOfWeek).toBe(2);
    expect(invalidated(client, ["shifts"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("is sequential: the next POST starts after the previous answer", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = intercept("post", SETUP_URLS.shifts, async ({ n }) => {
      if (n === 1) await gate;
      return undefined;
    });
    const { Wrapper } = seeded();
    const { result } = await renderHook(() => useCreateShifts(), { wrapper: Wrapper });
    let pending: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pending = result.current.mutateAsync({ days: [1, 2], ...fields });
      for (let i = 0; i < 30; i += 1) await new Promise((r) => setImmediate(r));
    });
    expect(calls.n).toBe(1);
    await act(async () => {
      release();
      await pending;
    });
    expect(calls.n).toBe(2);
  });

  it("reports a failed day, goes on with the others and still invalidates", async () => {
    const api = mockSetupApi();
    intercept(
      "post",
      SETUP_URLS.shifts,
      ({ n }) => (n === 2 ? problem(409, "SHIFT_OVERLAP") : undefined),
      {
        record: true,
      },
    );
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => useCreateShifts(), { wrapper: Wrapper });
    let outcome: Awaited<ReturnType<typeof result.current.mutateAsync>> = [];
    await act(async () => {
      outcome = await result.current.mutateAsync({ days: [2, 3, 4], ...fields });
    });
    expect(
      api.requestsTo("POST", "/shifts").map((p) => (p.body as { dayOfWeek: number }).dayOfWeek),
    ).toEqual([2, 3, 4]);
    expect(outcome.map((o) => [o.day, o.status])).toEqual([
      [2, "created"],
      [3, "failed"],
      [4, "created"],
    ]);
    const failed = outcome[1];
    expect(failed.status === "failed" && problemCode(failed.error)).toBe("SHIFT_OVERLAP");
    expect(invalidated(client, ["shifts"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("invalidates nothing when every day failed", async () => {
    mockSetupApi();
    intercept("post", SETUP_URLS.shifts, () => problem(409, "SHIFT_OVERLAP"));
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => useCreateShifts(), { wrapper: Wrapper });
    let outcome: Awaited<ReturnType<typeof result.current.mutateAsync>> = [];
    await act(async () => {
      outcome = await result.current.mutateAsync({ days: [2, 3], ...fields });
    });
    expect(outcome.map((o) => o.status)).toEqual(["failed", "failed"]);
    expect(invalidated(client, ["shifts"])).toBe(false);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(false);
  });
});

describe("usePatchShift", () => {
  it("sends the version and the changed fields, not the id", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => usePatchShift(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        id: shiftFixture.id,
        version: 1,
        name: "Cena tardi",
        dayOfWeek: 4,
      });
    });
    const [req] = api.requestsTo("PATCH", `/shifts/${shiftFixture.id}`);
    expect(req.body).toEqual({ name: "Cena tardi", dayOfWeek: 4, version: 1 });
    expect(invalidated(client, ["shifts"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("a stale patch (409) rejects and invalidates nothing", async () => {
    mockSetupApi();
    intercept("patch", `${SETUP_URLS.shifts}/:id`, () => problem(409, "CONCURRENT_MODIFICATION"));
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => usePatchShift(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ id: shiftFixture.id, version: 1, name: "X" }),
      ).rejects.toBeDefined();
    });
    expect(invalidated(client, ["shifts"])).toBe(false);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(false);
  });
});

describe("useDeleteShift", () => {
  it("deletes and invalidates shifts and the onboarding checklist", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => useDeleteShift(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(shiftFixture.id);
    });
    expect(api.requestsTo("DELETE", `/shifts/${shiftFixture.id}`)).toHaveLength(1);
    expect(invalidated(client, ["shifts"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("a failed delete rejects and invalidates nothing", async () => {
    mockSetupApi();
    intercept("delete", `${SETUP_URLS.shifts}/:id`, () => problem(404, "NOT_FOUND"));
    const { client, Wrapper } = seeded();
    const { result } = await renderHook(() => useDeleteShift(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(shiftFixture.id)).rejects.toBeDefined();
    });
    expect(invalidated(client, ["shifts"])).toBe(false);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(false);
  });
});

/**
 * Task 04-02, AC 1. Contract: docs/api-contract/openapi.yaml (`getTodayDashboard`).
 *
 * Assumed API of './api': `useTodayDashboard()` is a TanStack `useQuery` on
 * `['dashboard','today']` returning the `DashboardResponse`; `refetchInterval` 30 s, not in the
 * background (`refetchIntervalInBackground: false`), refetch on focus and on reconnect (so no
 * `staleTime` that hides the refetch). Failures reject with `ApiProblemError`; a rejected fetch
 * is any other error. Fake timers: setImmediate stays real (jest.config.js) so MSW answers.
 */
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { ApiProblemError } from "@/features/setup/apiProblem";
import { problem } from "@/test/problem";
import { createQueryWrapper } from "@/test/queryWrapper";
import {
  type DashboardBody,
  dashboardBody,
  mockDashboard,
  reservationItem,
} from "@/test/reservationHandlers";
import { HttpResponse } from "msw";

import { useTodayDashboard } from "./api";

const INTERVAL = 30_000;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-03T17:30:00Z"));
});
afterEach(() => {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

async function setup() {
  const { client, Wrapper } = createQueryWrapper();
  const view = await renderHook(() => useTodayDashboard(), { wrapper: Wrapper });
  const cleanup = async () => {
    await view.unmount();
    client.clear();
  };
  return { client, ...view, cleanup };
}

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

describe("useTodayDashboard", () => {
  it("loads GET /dashboard/today under ['dashboard','today']", async () => {
    const body = dashboardBody({}, [reservationItem()]);
    const calls = mockDashboard(body);
    const { client, result, cleanup } = await setup();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(body);
    expect(client.getQueryData(["dashboard", "today"])).toEqual(body);
    expect(calls.n).toBe(1);
    await cleanup();
  });

  it("requests again after 30 s, and again after another 30 s", async () => {
    const calls = mockDashboard((n) => dashboardBody({ generatedAt: `2026-12-03T17:3${n}:00Z` }));
    const { client, result, cleanup } = await setup();
    await waitFor(() => expect(calls.n).toBe(1));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await advance(INTERVAL - 1_000);
    expect(calls.n).toBe(1);
    await advance(1_000);
    await waitFor(() => expect(calls.n).toBe(2));
    await waitFor(() =>
      expect(client.getQueryData<DashboardBody>(["dashboard", "today"])?.generatedAt).toBe(
        "2026-12-03T17:32:00Z",
      ),
    );

    await advance(INTERVAL);
    await waitFor(() => expect(calls.n).toBe(3));
    await cleanup();
  });

  it("does not poll while the page is hidden, and refetches when it is visible again", async () => {
    const calls = mockDashboard();
    const { result, cleanup } = await setup();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(calls.n).toBe(1);

    await act(async () => focusManager.setFocused(false));
    await advance(INTERVAL * 4);
    expect(calls.n).toBe(1);

    await act(async () => focusManager.setFocused(true));
    await waitFor(() => expect(calls.n).toBe(2));
    await cleanup();
  });

  it("refetches when the window regains focus", async () => {
    const calls = mockDashboard();
    const { result, cleanup } = await setup();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(calls.n).toBe(2));
    await cleanup();
  });

  it("refetches when the connection comes back", async () => {
    const calls = mockDashboard();
    const { result, cleanup } = await setup();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await act(async () => onlineManager.setOnline(false));
    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(calls.n).toBe(2));
    await cleanup();
  });

  it("a server error is an ApiProblemError and keeps the last data on a failed refresh", async () => {
    const good = dashboardBody({}, [reservationItem()]);
    const calls = mockDashboard((n) => (n === 1 ? good : problem(500, "INTERNAL_ERROR")));
    const { result, cleanup } = await setup();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await advance(INTERVAL);
    await waitFor(() => expect(calls.n).toBe(2));
    await waitFor(() => expect(result.current.isError).toBe(true));
    const error = result.current.error;
    expect(error).toBeInstanceOf(ApiProblemError);
    expect((error as ApiProblemError).status).toBe(500);
    expect(result.current.data).toEqual(good);
    await cleanup();
  });

  it("a rejected fetch is an error that is not an ApiProblemError", async () => {
    mockDashboard(() => HttpResponse.error());
    const { result, cleanup } = await setup();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).not.toBeInstanceOf(ApiProblemError);
    await cleanup();
  });
});

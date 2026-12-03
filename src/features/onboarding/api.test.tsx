/**
 * Task 03-04: server state of onboarding (docs/tasks/03-setup-04-onboarding.md; contract:
 * docs/api-contract/openapi.yaml, OnboardingResponse and `POST /restaurant/publish`).
 *
 * Contract of `src/features/onboarding/api.ts` (named exports, TanStack Query + `apiClient`):
 *  - `useOnboarding()`  -> useQuery, key `['restaurant','onboarding']`, `GET /restaurant/onboarding`.
 *  - `usePublish()`     -> useMutation without variables, `POST /restaurant/publish`, resolves with the
 *                          OnboardingResponse. On success invalidates `['restaurant','onboarding']`
 *                          and `['restaurant']`. A failed call rejects from `mutateAsync` with an error
 *                          `problemCode` (src/features/auth/rateLimit.ts) can read.
 *  - `useOnboardingNavigation()` -> `{ showOnboardingTab, redirectToOnboarding }`, both true only when
 *                          the checklist loaded and `published` is `false`; false while loading, on
 *                          error and offline. It uses the same query as `useOnboarding`.
 * The hooks need only a QueryClientProvider.
 */
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { HttpResponse } from "msw";
import type { ReactNode } from "react";

import { problemCode } from "@/features/auth/rateLimit";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import {
  SETUP_URLS,
  intercept,
  mockSetupApi,
  onboardingCompleteFixture,
  onboardingFixture,
  onboardingPublishedFixture,
  restaurantFixture,
} from "@/test/setupHandlers";

import { useOnboarding, useOnboardingNavigation, usePublish } from "./api";

const ONBOARDING_KEY = ["restaurant", "onboarding"];

function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

const invalidated = (client: QueryClient, key: string[]) =>
  client.getQueryState(key)?.isInvalidated === true;

afterEach(() => onlineManager.setOnline(true));

describe("useOnboarding", () => {
  it("reads GET /restaurant/onboarding under ['restaurant','onboarding']", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => useOnboarding(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(onboardingFixture);
    expect(client.getQueryData(ONBOARDING_KEY)).toEqual(onboardingFixture);
    expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(1);
  });

  it("exposes a failed read as an error", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.onboarding, () => problem(500, "INTERNAL_ERROR"));
    const { Wrapper } = setup();
    const { result } = await renderHook(() => useOnboarding(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("usePublish", () => {
  it("posts to /restaurant/publish and resolves with the checklist", async () => {
    const api = mockSetupApi({ onboarding: onboardingCompleteFixture });
    const { Wrapper } = setup();
    const { result } = await renderHook(() => usePublish(), { wrapper: Wrapper });
    let response: unknown;
    await act(async () => {
      response = await result.current.mutateAsync();
    });
    expect(api.requestsTo("POST", "/restaurant/publish")).toHaveLength(1);
    expect(response).toMatchObject({ published: true, complete: true, missingSteps: [] });
  });

  it("on success invalidates the checklist and the restaurant", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    const { client, Wrapper } = setup();
    // No observers on these keys: invalidation shows up as `isInvalidated`.
    client.setQueryData(ONBOARDING_KEY, onboardingCompleteFixture);
    client.setQueryData(["restaurant"], restaurantFixture);
    client.setQueryData(["areas"], []);
    const { result } = await renderHook(() => usePublish(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
    expect(invalidated(client, ["restaurant"])).toBe(true);
    expect(invalidated(client, ["areas"])).toBe(false);
  });

  it.each([
    [422, "ONBOARDING_INCOMPLETE"],
    [403, "FORBIDDEN"],
    [403, "EMAIL_NOT_VERIFIED"],
  ])("a %s %s rejects with that code", async (status, code) => {
    mockSetupApi();
    intercept("post", SETUP_URLS.publish, () =>
      problem(status, code, status === 422 ? { missingSteps: ["hasShift"] } : {}),
    );
    const { Wrapper } = setup();
    const { result } = await renderHook(() => usePublish(), { wrapper: Wrapper });
    let caught: unknown;
    await act(async () => {
      caught = await result.current.mutateAsync().catch((e: unknown) => e);
    });
    expect(problemCode(caught)).toBe(code);
  });

  it("a 5xx rejects", async () => {
    mockSetupApi();
    intercept("post", SETUP_URLS.publish, () => problem(503, "UNAVAILABLE"));
    const { Wrapper } = setup();
    const { result } = await renderHook(() => usePublish(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toBeDefined();
    });
  });
});

describe("useOnboardingNavigation", () => {
  const read = async () => {
    const { Wrapper } = setup();
    const { result } = await renderHook(() => useOnboardingNavigation(), { wrapper: Wrapper });
    return result;
  };

  it("is false while the checklist is loading", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.onboarding, async () => {
      await gate;
      return undefined;
    });
    const result = await read();
    await settle(20);
    expect(result.current).toEqual({ showOnboardingTab: false, redirectToOnboarding: false });
    release();
    await waitFor(() => expect(result.current.showOnboardingTab).toBe(true));
  });

  it("is true for both once an unpublished checklist loaded", async () => {
    mockSetupApi({ onboarding: onboardingFixture });
    const result = await read();
    await waitFor(() =>
      expect(result.current).toEqual({ showOnboardingTab: true, redirectToOnboarding: true }),
    );
  });

  it("is true also for a complete but unpublished checklist", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    const result = await read();
    await waitFor(() => expect(result.current.redirectToOnboarding).toBe(true));
  });

  it("is false for a published restaurant", async () => {
    const api = mockSetupApi({ onboarding: onboardingPublishedFixture });
    const result = await read();
    await waitFor(() => expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(1));
    await settle(20);
    expect(result.current).toEqual({ showOnboardingTab: false, redirectToOnboarding: false });
  });

  it("is false when the read failed (5xx)", async () => {
    mockSetupApi();
    const calls = intercept("get", SETUP_URLS.onboarding, () => problem(500, "INTERNAL_ERROR"));
    const result = await read();
    await waitFor(() => expect(calls.n).toBe(1));
    await settle(20);
    expect(result.current).toEqual({ showOnboardingTab: false, redirectToOnboarding: false });
  });

  it("is false on a network error", async () => {
    mockSetupApi();
    const calls = intercept("get", SETUP_URLS.onboarding, () => HttpResponse.error());
    const result = await read();
    await waitFor(() => expect(calls.n).toBe(1));
    await settle(20);
    expect(result.current).toEqual({ showOnboardingTab: false, redirectToOnboarding: false });
  });

  it("is false while offline (request paused, no data)", async () => {
    const api = mockSetupApi();
    onlineManager.setOnline(false);
    const result = await read();
    await settle(20);
    expect(result.current).toEqual({ showOnboardingTab: false, redirectToOnboarding: false });
    expect(api.requestsTo("GET", "/restaurant/onboarding")).toHaveLength(0);
  });

  it("follows the cache: publishing turns both off", async () => {
    mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(
      () => ({ nav: useOnboardingNavigation(), publish: usePublish() }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.nav.showOnboardingTab).toBe(true));
    await act(async () => {
      await result.current.publish.mutateAsync();
    });
    await waitFor(() =>
      expect(result.current.nav).toEqual({ showOnboardingTab: false, redirectToOnboarding: false }),
    );
    expect(client.getQueryData(ONBOARDING_KEY)).toMatchObject({ published: true });
  });
});

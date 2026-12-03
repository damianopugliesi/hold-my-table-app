/**
 * Task 03-06: server state of the floor (docs/tasks/03-setup-06-floor.md, chapter 03 Shared
 * conventions: Server state). Contract: docs/api-contract/openapi.yaml (Layout: areas, tables).
 *
 * Contract of `src/features/floor/api.ts` (named exports, TanStack Query + generated `apiClient`):
 *  - `useAreas()`  -> useQuery, key `['areas']`, `GET /areas`, staleTime 5 min.
 *  - `useTables()` -> useQuery, key `['tables']`, `GET /tables`, staleTime 5 min.
 *  - `useCreateArea()`  mutation, variables = CreateAreaRequest body (`POST /areas`).
 *  - `usePatchArea()`   mutation, variables = `{ id, version, ...fields }`; `PATCH /areas/{id}` with
 *                       body `{ ...fields, version }` (no `id` in the body).
 *  - `useDeleteArea()`  mutation, variables = the area id (string); `DELETE /areas/{id}`.
 *  - `useCreateTable()` mutation, variables = CreateTableRequest body (`POST /tables`).
 *  - `usePatchTable()`  mutation, variables = `{ id, version, force?, ...fields }`; body
 *                       `{ ...fields, version }`; query `force=true` ONLY when `force === true`.
 *  - `useDeleteTable()` mutation, variables = the table id (string).
 *  - Mutations are not optimistic. On success each invalidates its own key and
 *    `['restaurant','onboarding']`; deleting an area also invalidates `['tables']`.
 *  - The hooks need only a QueryClientProvider (no session provider).
 *  - A failed mutation rejects from `mutateAsync` / sets `isError` (the screens read the problem
 *    code with `problemCode` from the error).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { problem } from "@/test/problem";
import {
  SETUP_URLS,
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  intercept,
  mockSetupApi,
  tableFixture,
} from "@/test/setupHandlers";

import {
  useAreas,
  useCreateArea,
  useCreateTable,
  useDeleteArea,
  useDeleteTable,
  usePatchArea,
  usePatchTable,
  useTables,
} from "./api";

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
  // Observers do not exist for these keys: invalidation shows up as `isInvalidated`.
  client.setQueryData(ONBOARDING_KEY, { complete: false });
  client.setQueryData(["areas"], [areaFixture]);
  client.setQueryData(["tables"], [tableFixture]);
  return { client, Wrapper };
}

const invalidated = (client: QueryClient, key: string[]) =>
  client.getQueryState(key)?.isInvalidated === true;

describe("queries", () => {
  it("useAreas reads GET /areas under ['areas']", async () => {
    const api = mockSetupApi();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useAreas(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([areaFixture, counterAreaFixture]);
    expect(client.getQueryData(["areas"])).toEqual([areaFixture, counterAreaFixture]);
    expect(api.requestsTo("GET", "/areas")).toHaveLength(1);
  });

  it("useTables reads GET /tables under ['tables']", async () => {
    mockSetupApi();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useTables(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([tableFixture, counterTableFixture]);
    expect(client.getQueryData(["tables"])).toEqual([tableFixture, counterTableFixture]);
  });

  it("keeps the lists fresh for 5 minutes: a second mount does not refetch", async () => {
    const api = mockSetupApi();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const first = await renderHook(() => useAreas(), { wrapper: Wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    const second = await renderHook(() => useAreas(), { wrapper: Wrapper });
    expect(second.result.current.data).toEqual([areaFixture, counterAreaFixture]);
    expect(api.requestsTo("GET", "/areas")).toHaveLength(1);
  });

  it("exposes a failed read as an error", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.areas, () => problem(500, "INTERNAL_ERROR"));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(() => useAreas(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("area mutations", () => {
  it("create posts the body and invalidates areas and the onboarding checklist", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => useCreateArea(), { wrapper: Wrapper });
    const body = { name: "Terrazza", kind: "OUTDOOR" as const, bookableOnline: false };
    await act(async () => {
      await result.current.mutateAsync(body);
    });
    expect(api.requestsTo("POST", "/areas")[0].body).toEqual(body);
    expect(invalidated(client, ["areas"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
    expect(invalidated(client, ["tables"])).toBe(false);
  });

  it("patch sends the version and the changed fields, not the id", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => usePatchArea(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: areaFixture.id, version: 1, name: "Sala nuova" });
    });
    const [req] = api.requestsTo("PATCH", `/areas/${areaFixture.id}`);
    expect(req.body).toEqual({ name: "Sala nuova", version: 1 });
    expect(invalidated(client, ["areas"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("delete invalidates areas, tables and the onboarding checklist", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => useDeleteArea(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(areaFixture.id);
    });
    expect(api.requestsTo("DELETE", `/areas/${areaFixture.id}`)).toHaveLength(1);
    expect(invalidated(client, ["areas"])).toBe(true);
    expect(invalidated(client, ["tables"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("a refused delete (409 AREA_IN_USE) rejects and invalidates nothing", async () => {
    mockSetupApi();
    intercept("delete", `${SETUP_URLS.areas}/:id`, () => problem(409, "AREA_IN_USE"));
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => useDeleteArea(), { wrapper: Wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(areaFixture.id)).rejects.toBeDefined();
    });
    expect(invalidated(client, ["areas"])).toBe(false);
    expect(invalidated(client, ["tables"])).toBe(false);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(false);
  });
});

describe("table mutations", () => {
  it("create posts the body and invalidates tables and the onboarding checklist", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => useCreateTable(), { wrapper: Wrapper });
    const body = {
      areaId: counterAreaFixture.id,
      label: "B1",
      kind: "COUNTER" as const,
      minSeats: 1,
      maxSeats: 10,
      maxPartySize: 4,
      active: true,
    };
    await act(async () => {
      await result.current.mutateAsync(body);
    });
    expect(api.requestsTo("POST", "/tables")[0].body).toEqual(body);
    expect(invalidated(client, ["tables"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
    expect(invalidated(client, ["areas"])).toBe(false);
  });

  it("patch sends the version, no force by default", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => usePatchTable(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({ id: tableFixture.id, version: 1, label: "T9" });
    });
    const [req] = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(req.body).toEqual({ label: "T9", version: 1 });
    expect(req.query.force).toBeUndefined();
    expect(invalidated(client, ["tables"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("patch sends force=true only when asked", async () => {
    const api = mockSetupApi();
    const { Wrapper } = setup();
    const { result } = await renderHook(() => usePatchTable(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        id: tableFixture.id,
        version: 1,
        active: false,
        force: true,
      });
    });
    const [req] = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(req.query).toEqual({ force: "true" });
    expect(req.body).toEqual({ active: false, version: 1 });
  });

  it("delete removes the table and invalidates tables and the onboarding checklist", async () => {
    const api = mockSetupApi();
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => useDeleteTable(), { wrapper: Wrapper });
    await act(async () => {
      await result.current.mutateAsync(tableFixture.id);
    });
    expect(api.requestsTo("DELETE", `/tables/${tableFixture.id}`)).toHaveLength(1);
    expect(invalidated(client, ["tables"])).toBe(true);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(true);
  });

  it("a stale patch (409) rejects and invalidates nothing", async () => {
    mockSetupApi();
    intercept("patch", `${SETUP_URLS.tables}/:id`, () => problem(409, "CONCURRENT_MODIFICATION"));
    const { client, Wrapper } = setup();
    const { result } = await renderHook(() => usePatchTable(), { wrapper: Wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({ id: tableFixture.id, version: 1, label: "T9" }),
      ).rejects.toBeDefined();
    });
    expect(invalidated(client, ["tables"])).toBe(false);
    expect(invalidated(client, ONBOARDING_KEY)).toBe(false);
  });
});

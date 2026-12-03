/**
 * Task 03-03: useRole (docs/chapters/03-setup.md, Shared conventions, Roles).
 *
 * Contract of `src/features/auth/useRole.ts`: named export `useRole()` returning
 * `{ role, canEdit, isLoading }`. The role comes from `GET /me` (through `useMe`): with one
 * membership its role; with several, the membership whose `restaurantId` equals `GET /restaurant`
 * `id` (read through the `['restaurant']` query, only when there are several memberships).
 * `canEdit` is `role === 'OWNER'`; while loading, on error or when the role is unknown it is
 * false, and `role` is not an editor role. Must be used inside the SessionProvider and
 * QueryClientProvider.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { problem } from "@/test/problem";
import { server } from "@/test/server";
import { HttpResponse, http } from "msw";
import { ME_URL, mockRefreshSignedIn } from "@/test/sessionHandlers";
import {
  OTHER_RESTAURANT_ID,
  RESTAURANT_ID,
  SETUP_URLS,
  mockMeWithRole,
  mockSetupApi,
  restaurantFixture,
} from "@/test/setupHandlers";
import { settle } from "@/test/act";

import { createQueryClient } from "./queryClient";
import { SessionProvider } from "./SessionProvider";
import { tokenStore } from "./tokenStore";
import { useRole } from "./useRole";

beforeEach(() => {
  tokenStore.clear("logout");
  mockRefreshSignedIn();
});
afterEach(() => tokenStore.clear("logout"));

function setup() {
  const client = createQueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
  return { client, Wrapper };
}

async function renderRole() {
  const { client, Wrapper } = setup();
  const view = await renderHook(() => useRole(), { wrapper: Wrapper });
  return { ...view, client };
}

describe("useRole", () => {
  it("is not editable while /me is loading", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(ME_URL, async () => {
        await gate;
        return HttpResponse.json({});
      }),
    );
    const { result, unmount, client } = await renderRole();
    expect(result.current.canEdit).toBe(false);
    expect(result.current.isLoading).toBe(true);
    release();
    await settle();
    unmount();
    client.clear();
  });

  it("OWNER can edit", async () => {
    mockMeWithRole("OWNER");
    const api = mockSetupApi();
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.role).toBe("OWNER");
    expect(result.current.canEdit).toBe(true);
    expect(api.requests).toEqual([]);
    unmount();
    client.clear();
  });

  it.each(["MANAGER", "STAFF"] as const)("%s cannot edit", async (role) => {
    mockMeWithRole(role);
    mockSetupApi();
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.role).toBe(role);
    expect(result.current.canEdit).toBe(false);
    unmount();
    client.clear();
  });

  it("a /me error is not editable and not loading", async () => {
    server.use(
      http.get(ME_URL, () => problem(500, "INTERNAL_ERROR")),
    );
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canEdit).toBe(false);
    unmount();
    client.clear();
  });

  it("one membership: never calls GET /restaurant", async () => {
    mockMeWithRole("OWNER");
    const api = mockSetupApi();
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.canEdit).toBe(true));
    await settle(20);
    expect(api.requestsTo("GET", "/restaurant")).toEqual([]);
    unmount();
    client.clear();
  });

  it("two memberships: uses the one matching GET /restaurant (second is OWNER)", async () => {
    mockMeWithRole(["MANAGER", "OWNER"]);
    mockSetupApi({ restaurant: { ...restaurantFixture, id: OTHER_RESTAURANT_ID } });
    const { result, unmount, client } = await renderRole();
    expect(result.current.canEdit).toBe(false);
    await waitFor(() => expect(result.current.role).toBe("OWNER"));
    expect(result.current.canEdit).toBe(true);
    expect(result.current.isLoading).toBe(false);
    unmount();
    client.clear();
  });

  it("two memberships: the first matches and is MANAGER, so not editable", async () => {
    mockMeWithRole(["MANAGER", "OWNER"]);
    mockSetupApi({ restaurant: { ...restaurantFixture, id: RESTAURANT_ID } });
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.role).toBe("MANAGER"));
    expect(result.current.canEdit).toBe(false);
    unmount();
    client.clear();
  });

  it("two memberships, no match: unknown role, not editable", async () => {
    mockMeWithRole(["OWNER", "OWNER"]);
    mockSetupApi({
      restaurant: { ...restaurantFixture, id: "99999999-9999-4999-8999-999999999999" },
    });
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canEdit).toBe(false);
    unmount();
    client.clear();
  });

  it("two memberships and GET /restaurant fails: not editable", async () => {
    mockMeWithRole(["OWNER", "OWNER"]);
    server.use(http.get(SETUP_URLS.restaurant, () => problem(500, "INTERNAL_ERROR")));
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canEdit).toBe(false);
    unmount();
    client.clear();
  });

  it("no memberships: unknown role, not editable", async () => {
    mockMeWithRole("OWNER", []);
    const { result, unmount, client } = await renderRole();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.canEdit).toBe(false);
    unmount();
    client.clear();
  });
});

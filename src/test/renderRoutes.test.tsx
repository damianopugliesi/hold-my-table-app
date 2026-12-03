import { router as appRouter } from "expo-router";
import { act, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import { useMe } from "@/features/auth/useMe";
import { tokenStore } from "@/features/auth/tokenStore";

import { pageStub, renderRoutesWithSession } from "./renderRoutes";

function Role() {
  const { data } = useMe();
  return <Text testID="role">{data?.memberships[0]?.role ?? "none"}</Text>;
}

afterEach(() => tokenStore.clear("logout"));

describe("renderRoutesWithSession", () => {
  it("renders the route signed in, with /me answered for the role", async () => {
    const { meCalls } = await renderRoutesWithSession(
      { index: pageStub("home"), "settings/index": Role },
      "/settings",
      { roles: "STAFF" },
    );
    await waitFor(() => expect(screen.getByTestId("role")).toHaveTextContent("STAFF"));
    expect(meCalls.n).toBe(1);
  });

  it("keeps navigating between the given routes", async () => {
    const { router } = await renderRoutesWithSession(
      { index: pageStub("home"), "settings/index": pageStub("settings") },
      "/",
    );
    expect(screen.getByText("Page home")).toBeOnTheScreen();
    await act(async () => {
      appRouter.push("/settings");
    });
    expect(screen.getByText("Page settings")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/settings");
  });
});

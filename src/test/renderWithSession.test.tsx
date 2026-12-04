import { screen, waitFor } from "@testing-library/react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Text } from "react-native";

import { settle } from "./act";
import { useMe } from "@/features/auth/useMe";
import { tokenStore } from "@/features/auth/tokenStore";

import { renderWithSession } from "./renderWithSession";

function Role() {
  const { data } = useMe();
  return <Text testID="role">{data?.memberships[0]?.role ?? "none"}</Text>;
}

function Client({ label }: { label: string }) {
  useQueryClient();
  return <Text testID="client">{label}</Text>;
}

afterEach(() => tokenStore.clear("logout"));

describe("renderWithSession", () => {
  it("signs in and answers /me with the requested role", async () => {
    const { meCalls, client } = await renderWithSession(<Role />, { roles: "STAFF" });
    await waitFor(() => expect(screen.getByTestId("role")).toHaveTextContent("STAFF"));
    expect(meCalls.n).toBe(1);
    expect(client.getQueryData(["me"])).toBeDefined();
  });

  it("defaults to OWNER", async () => {
    await renderWithSession(<Role />);
    await waitFor(() => expect(screen.getByTestId("role")).toHaveTextContent("OWNER"));
  });
});

describe("renderWithSession rerender", () => {
  it("keeps the QueryClient and session providers", async () => {
    const { rerender } = await renderWithSession(<Client label="one" />);
    await rerender(<Client label="two" />);
    expect(screen.getByTestId("client")).toHaveTextContent("two");
  });
});

describe("renderWithSession meGate", () => {
  it("holds /me back until the gate resolves", async () => {
    let release: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await renderWithSession(<Role />, { roles: "MANAGER", meGate });
    await settle(20);
    expect(screen.getByTestId("role")).toHaveTextContent("none");
    release();
    await waitFor(() => expect(screen.getByTestId("role")).toHaveTextContent("MANAGER"));
  });
});

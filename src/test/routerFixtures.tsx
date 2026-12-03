/**
 * Test helpers for expo-router tests: a configurable login route fixture and a helper that
 * boots the router signed in or out and waits for the session bootstrap.
 */
import { renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import { useLocalSearchParams } from "expo-router";

import {
  mockRefreshSignedIn,
  mockRefreshSignedOut,
  sessionReady,
} from "./sessionHandlers";

/**
 * A `login` route that prints the given search params as `key:<value|none>`, space separated in
 * the order given (e.g. `["reason", "next"]` prints `reason:none next:none`).
 */
export function makeLoginFixture(keys: ("reason" | "next")[]) {
  return function LoginFixture() {
    const params = useLocalSearchParams<{ next?: string; reason?: string }>();
    return (
      <>
        <Text>Page login</Text>
        <Text>
          {keys.map((key) => `${key}:${params[key] ?? "none"}`).join(" ")}
        </Text>
      </>
    );
  };
}

/** Mocks the silent refresh (signed in by default), renders the routes and waits for the gate. */
export async function openRouter(
  routes: Parameters<typeof renderRouter>[0],
  url: string,
  { signedIn = true }: { signedIn?: boolean } = {},
) {
  if (signedIn) mockRefreshSignedIn();
  else mockRefreshSignedOut();
  const router = await renderRouter(routes, { initialUrl: url });
  await sessionReady();
  return router;
}

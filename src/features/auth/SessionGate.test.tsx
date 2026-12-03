/**
 * Task 02-03: SessionGate.
 *
 * Contract of `src/features/auth/SessionGate.tsx`: named export `SessionGate({ children })`,
 * rendered inside `SessionProvider` (and ThemeProvider). It reads `useSession()`:
 *  - `checking`  -> `LaunchScreen` (accessibilityLabel `common:launch.label`), children NOT rendered;
 *  - `offline`   -> `ErrorState` ("Riprova" button calling `retry()`) plus `OfflineBanner`
 *                   (text `common:state.offline`), children NOT rendered;
 *  - `signedIn` / `signedOut` -> children.
 * No redirects here (task 02-04).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react-native";
import * as fs from "fs";
import { HttpResponse } from "msw";
import * as path from "path";
import { Text } from "react-native";

import { mockRefresh, refreshCalls, tokens } from "@/test/authHandlers";

import { renderWithTheme } from "../../test/renderWithTheme";
import { SessionGate } from "./SessionGate";
import { SessionProvider } from "./SessionProvider";
import { tokenStore } from "./tokenStore";

const launchLabel =
  (
    JSON.parse(
      fs.readFileSync(
        path.join(
          __dirname,
          "..",
          "..",
          "i18n",
          "locales",
          "it",
          "common.json",
        ),
        "utf8",
      ),
    ) as { launch?: { label?: string } }
  ).launch?.label ?? "__missing launch.label__";


async function renderGate() {
  const client = new QueryClient();
  return renderWithTheme(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <SessionGate>
          <Text>PROTECTED CONTENT</Text>
        </SessionGate>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  refreshCalls.n = 0;
  tokenStore.clear("logout");
});
afterEach(() => {
  jest.restoreAllMocks();
  tokenStore.clear("logout");
});

describe("SessionGate", () => {
  it("shows the launch screen and no children until the refresh answers", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockRefresh(async () => {
      await gate;
      return tokens("a");
    });

    await renderGate();

    expect(screen.getByLabelText(launchLabel)).toBeOnTheScreen();
    expect(screen.queryByText("PROTECTED CONTENT")).toBeNull();

    release();
    expect(await screen.findByText("PROTECTED CONTENT")).toBeOnTheScreen();
    expect(screen.queryByLabelText(launchLabel)).toBeNull();
  });

  it("renders the children when signed in (refresh 200)", async () => {
    mockRefresh(() => tokens("a"));
    await renderGate();
    expect(await screen.findByText("PROTECTED CONTENT")).toBeOnTheScreen();
  });

  it("renders the children when signed out (refresh 401): the guards are 02-04", async () => {
    mockRefresh(() =>
      HttpResponse.json(
        {
          type: "about:blank",
          title: "x",
          status: 401,
          code: "TOKEN_EXPIRED",
          traceId: "t",
        },
        {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    );
    await renderGate();
    expect(await screen.findByText("PROTECTED CONTENT")).toBeOnTheScreen();
  });

  it("on a network error shows the offline screen with Riprova and the offline banner", async () => {
    mockRefresh(() => HttpResponse.error());
    await renderGate();

    expect(
      await screen.findByRole("button", { name: "Riprova" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Sei offline. Alcune funzioni non sono disponibili."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("PROTECTED CONTENT")).toBeNull();
    expect(screen.queryByLabelText(launchLabel)).toBeNull();
  });

  it("Riprova repeats the refresh and, when it succeeds, shows the children", async () => {
    mockRefresh(() => HttpResponse.error());
    await renderGate();
    await screen.findByRole("button", { name: "Riprova" });
    const before = refreshCalls.n;

    mockRefresh(() => tokens("a"));
    await fireEvent.press(screen.getByRole("button", { name: "Riprova" }));

    expect(await screen.findByText("PROTECTED CONTENT")).toBeOnTheScreen();
    expect(refreshCalls.n).toBe(before + 1);
    expect(screen.queryByRole("button", { name: "Riprova" })).toBeNull();
  });
});

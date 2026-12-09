/**
 * Task 05b-01: BackButton (docs/tasks/05b-fixes-01-settings-back.md, ACs 2, 3, 4; chapter 05b
 * Shared conventions, Back control).
 *
 * Contract of `src/components/BackButton.tsx` (named export `BackButton`):
 *  - props `fallbackHref` (required) and optional `label`; default name `common:back`
 *    ("Indietro" / "Back"), role button, arrow only (no visible text, task 05b-10 AC 1 supersedes 05b-01's
 *    "visible text"), touch target 44 x 44 (>= sizes.touchTarget both ways).
 *  - press: `router.back()` when `router.canGoBack()`, otherwise `router.replace(fallbackHref)`.
 */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";

import { i18n } from "@/i18n";
import { sizes } from "@/theme";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { mockSetupApi } from "@/test/setupHandlers";

import { BackButton } from "./BackButton";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

function Detail() {
  return (
    <>
      <Text>Page detail</Text>
      <BackButton fallbackHref="/settings" />
    </>
  );
}

const open = (url: string) =>
  renderRoutesWithSession(
    { index: pageStub("oggi"), "settings/index": pageStub("settings"), "settings/detail": Detail },
    url,
  );

const backButton = () => screen.getByRole("button", { name: t("common:back") });

describe("BackButton labels", () => {
  it("is named Indietro in Italian and Back in English", async () => {
    expect(i18n.getResource("it", "common", "back")).toBe("Indietro");
    expect(i18n.getResource("en", "common", "back")).toBe("Back");
  });
});

describe("BackButton", () => {
  beforeEach(() => {
    mockSetupApi();
  });

  it("has an accessible name, no visible text and a 44 x 44 touch target", async () => {
    await open("/settings/detail");
    const button = backButton();
    expect(button).toBeOnTheScreen();
    expect(screen.queryByText(t("common:back"))).toBeNull();
    const style = StyleSheet.flatten(button.props.style) as {
      height?: number;
      minHeight?: number;
      width?: number;
      minWidth?: number;
    };
    expect(Math.max(style.height ?? 0, style.minHeight ?? 0)).toBeGreaterThanOrEqual(
      sizes.touchTarget,
    );
    expect(Math.max(style.width ?? 0, style.minWidth ?? 0)).toBeGreaterThanOrEqual(
      sizes.touchTarget,
    );
  });

  it("uses the label prop as the accessible name, still without visible text", async () => {
    await renderRoutesWithSession(
      {
        index: pageStub("oggi"),
        "settings/index": pageStub("settings"),
        "settings/detail": function Labelled() {
          return <BackButton fallbackHref="/settings" label="Torna alle impostazioni" />;
        },
      },
      "/settings/detail",
    );
    expect(screen.getByRole("button", { name: "Torna alle impostazioni" })).toBeOnTheScreen();
    expect(screen.queryByText("Torna alle impostazioni")).toBeNull();
    expect(screen.getByTestId("settings-back")).toBeOnTheScreen();
  });

  it("goes back in the history when there is one", async () => {
    await open("/settings");
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    await act(async () => {
      router.push("/settings/detail" as never);
    });
    expect(await screen.findByText("Page detail")).toBeOnTheScreen();
    await fireEvent.press(backButton());
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    expect(screen.queryByText("Page detail")).toBeNull();
  });

  it("opens the fallback when opened directly by URL", async () => {
    await open("/settings/detail");
    expect(router.canGoBack()).toBe(false);
    await fireEvent.press(backButton());
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    expect(screen.queryByText("Page detail")).toBeNull();
  });
});

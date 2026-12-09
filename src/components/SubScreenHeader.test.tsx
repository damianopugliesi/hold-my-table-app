/**
 * Task 05b-10: SubScreenHeader (docs/tasks/05b-fixes-10-header-row.md, AC 2).
 *
 * Contract of `src/components/SubScreenHeader.tsx` (named export `SubScreenHeader`):
 *  - props `fallbackHref`, `title`, optional `trailing` (node).
 *  - one row (testID `sub-screen-header`, flexDirection row, items centred) holding the
 *    BackButton (testID `settings-back`, arrow only), the title (role header) and `trailing`.
 *  - the back button works as BackButton (history back, else replace with `fallbackHref`).
 */
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";

import { i18n } from "@/i18n";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { mockSetupApi } from "@/test/setupHandlers";

import { SubScreenHeader } from "./SubScreenHeader";

const t = (key: string) => String(i18n.t(key as never));

function Detail() {
  return (
    <SubScreenHeader
      fallbackHref="/settings"
      title="Titolo di prova"
      trailing={<Text testID="header-trailing">Azione</Text>}
    />
  );
}

function Plain() {
  return <SubScreenHeader fallbackHref="/settings" title="Solo titolo" />;
}

const open = (url: string, detail = Detail) =>
  renderRoutesWithSession(
    { index: pageStub("oggi"), "settings/index": pageStub("settings"), "settings/detail": detail },
    url,
  );

describe("SubScreenHeader", () => {
  beforeEach(() => {
    mockSetupApi();
  });

  it("shows the back arrow, the title as a header and the trailing node in one row", async () => {
    await open("/settings/detail");
    const row = screen.getByTestId("sub-screen-header");
    const style = StyleSheet.flatten(row.props.style) as {
      flexDirection?: string;
      alignItems?: string;
    };
    expect(style.flexDirection).toBe("row");
    expect(style.alignItems).toBe("center");
    expect(within(row).getByRole("button", { name: t("common:back") })).toBeOnTheScreen();
    expect(within(row).getByRole("header", { name: "Titolo di prova" })).toBeOnTheScreen();
    expect(within(row).getByTestId("header-trailing")).toBeOnTheScreen();
    expect(within(row).getByTestId("settings-back")).toBeOnTheScreen();
    expect(screen.queryByText(t("common:back"))).toBeNull();
  });

  it("renders without a trailing node", async () => {
    await open("/settings/detail", Plain);
    expect(screen.getByRole("header", { name: "Solo titolo" })).toBeOnTheScreen();
    expect(screen.getByTestId("settings-back")).toBeOnTheScreen();
    expect(screen.queryByTestId("header-trailing")).toBeNull();
  });

  it("goes back in the history when there is one", async () => {
    await open("/settings");
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    await act(async () => {
      router.push("/settings/detail" as never);
    });
    expect(await screen.findByText("Titolo di prova")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("settings-back"));
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
    expect(screen.queryByText("Titolo di prova")).toBeNull();
  });

  it("opens the fallback when opened directly by URL", async () => {
    await open("/settings/detail");
    expect(router.canGoBack()).toBe(false);
    await fireEvent.press(screen.getByTestId("settings-back"));
    expect(await screen.findByText("Page settings")).toBeOnTheScreen();
  });
});

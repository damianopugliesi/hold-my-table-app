/**
 * Task 05-09: the unsaved guard goes through the navigation guard registry. The screen registers a
 * guard while armed (dirty form) and never reassigns `router.navigate`. Tab bar and sidebar are
 * driven through `AppShell` (the caller of `requestNavigation`).
 *
 * Note: the 05-06 tests that call `router.navigate(...)` directly cannot see the registry
 * (see the task report); the AppShell paths are covered here.
 */
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Slot, router as expoRouter } from "expo-router";

import { AppShell } from "@/components/AppShell";
import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { dashboardBody, mockDashboard } from "@/test/reservationHandlers";
import { areaFixture, mockSetupApi, rollingShift, tableFixture } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { NewReservationScreen } from "./NewReservationScreen";

const t = (key: string) => String(i18n.t(key as never));

const routes = {
  "(app)/_layout": () => (
    <AppShell>
      <Slot />
    </AppShell>
  ),
  "(app)/index": pageStub("Oggi"),
  "(app)/layout": pageStub("Sala"),
  "(app)/reservations/new": NewReservationScreen,
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-03T18:10:00Z"));
  mockSetupApi({
    shifts: [rollingShift({ dayOfWeek: 4 })],
    areas: [areaFixture],
    tables: [tableFixture],
  });
  mockDashboard(dashboardBody({}, []));
});
afterEach(() => {
  jest.useRealTimers();
});

async function openForm() {
  const view = await renderRoutesWithSession(routes, "/");
  await act(async () => expoRouter.push("/reservations/new"));
  await screen.findByTestId("new-reservation-form");
  return view;
}
const typeName = () =>
  fireEvent.changeText(screen.getByLabelText(t("reservations:new.guest.name")), "Anna");
const sheet = () => screen.findByTestId("new-reservation-unsaved");

describe.each([
  ["tab bar", 375, "tab"],
  ["sidebar", 1280, "link"],
] as const)("unsaved guard from the %s", (_name, width, role) => {
  beforeEach(async () => {
    await setWidth(width);
  });

  it("an untouched form leaves at once", async () => {
    const view = await openForm();
    await fireEvent.press(screen.getByRole(role, { name: "Sala" }));
    expect(await screen.findByText("Page Sala")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
    expect(view.router.getPathname()).toBe("/layout");
  });

  it("an edited form asks, and Continua a modificare stays", async () => {
    const view = await openForm();
    await typeName();
    await fireEvent.press(screen.getByRole(role, { name: "Sala" }));
    const open = await sheet();
    expect(view.router.getPathname()).toBe("/reservations/new");
    await fireEvent.press(
      within(open).getByRole("button", { name: t("reservations:new.unsaved.stay") }),
    );
    expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
    expect(view.router.getPathname()).toBe("/reservations/new");
  });

  it("Esci senza salvare goes where the user was heading", async () => {
    const view = await openForm();
    await typeName();
    await fireEvent.press(screen.getByRole(role, { name: "Sala" }));
    await fireEvent.press(
      within(await sheet()).getByRole("button", { name: t("reservations:new.unsaved.leave") }),
    );
    expect(await screen.findByText("Page Sala")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-form")).toBeNull();
    expect(view.router.getPathname()).toBe("/layout");

    // The form is gone: the tabs are free again.
    await fireEvent.press(screen.getByRole(role, { name: "Oggi" }));
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
  });
});

it("never reassigns router.navigate while the guard is armed", async () => {
  await setWidth(375);
  await openForm();
  const original = expoRouter.navigate;
  await typeName();
  await settle();
  expect(expoRouter.navigate).toBe(original);
});

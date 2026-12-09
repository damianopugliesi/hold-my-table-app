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
import { nameStarting } from "@/test/names";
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
  fireEvent.changeText(
    screen.getByLabelText(nameStarting(t("reservations:new.guest.name"))),
    "Anna",
  );
const sheet = () => screen.findByTestId("new-reservation-unsaved");

const nameInput = () => screen.getByLabelText(nameStarting(t("reservations:new.guest.name")));

describe.each([
  ["tab bar", 375, "tab"],
  ["sidebar", 1280, "link"],
] as const)("unsaved guard from the %s", (_name, width, role) => {
  beforeEach(async () => {
    await setWidth(width);
  });

  describe.each([
    ["Sala", "/layout", "Page Sala"],
    ["Oggi", "/", "Page Oggi"],
  ] as const)("heading to %s", (entry, path, page) => {
    const press = () => fireEvent.press(screen.getByRole(role, { name: entry }));

    it("an untouched form leaves at once", async () => {
      const view = await openForm();
      await press();
      expect(await screen.findByText(page)).toBeOnTheScreen();
      expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
      expect(view.router.getPathname()).toBe(path);
    });

    it("an edited form asks and stays on the form", async () => {
      const view = await openForm();
      await typeName();
      await press();
      const open = await sheet();
      expect(
        within(open).getByRole("button", { name: t("reservations:new.unsaved.leave") }),
      ).toBeOnTheScreen();
      expect(view.router.getPathname()).toBe("/reservations/new");
      expect(screen.queryByText(page)).toBeNull();
    });

    it("Continua a modificare keeps the input and the route", async () => {
      const view = await openForm();
      await typeName();
      await press();
      const open = await sheet();
      await fireEvent.press(
        within(open).getByRole("button", { name: t("reservations:new.unsaved.stay") }),
      );
      await settle();
      expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
      expect(nameInput()).toHaveDisplayValue("Anna");
      expect(view.router.getPathname()).toBe("/reservations/new");
    });

    it("Esci senza salvare goes where the user was heading", async () => {
      const view = await openForm();
      await typeName();
      await press();
      await fireEvent.press(
        within(await sheet()).getByRole("button", { name: t("reservations:new.unsaved.leave") }),
      );
      expect(await screen.findByText(page)).toBeOnTheScreen();
      expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
      expect(screen.queryByTestId("new-reservation-form")).toBeNull();
      expect(view.router.getPathname()).toBe(path);
    });
  });

  it("after leaving the form the tabs are free again", async () => {
    await openForm();
    await typeName();
    await fireEvent.press(screen.getByRole(role, { name: "Sala" }));
    await fireEvent.press(
      within(await sheet()).getByRole("button", { name: t("reservations:new.unsaved.leave") }),
    );
    expect(await screen.findByText("Page Sala")).toBeOnTheScreen();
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

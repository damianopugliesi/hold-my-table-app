/** Task 05-06 hardening: once the form is gone, `router.navigate` is no longer guarded. */
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router as expoRouter } from "expo-router";

import { i18n } from "@/i18n";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import { dashboardBody, mockDashboard } from "@/test/reservationHandlers";
import { areaFixture, mockSetupApi, rollingShift, tableFixture } from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { NewReservationScreen } from "./NewReservationScreen";

const t = (key: string) => String(i18n.t(key as never));

it("navigates without the guard after the form was left", async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-03T18:10:00Z"));
  mockSetupApi({
    shifts: [rollingShift({ dayOfWeek: 4 })],
    areas: [areaFixture],
    tables: [tableFixture],
  });
  mockDashboard(dashboardBody({}, []));
  await setWidth(375);
  const view = await renderRoutesWithSession(
    { index: pageStub("Oggi"), layout: pageStub("Sala"), "reservations/new": NewReservationScreen },
    "/",
  );
  await act(async () => expoRouter.push("/reservations/new"));
  await screen.findByTestId("new-reservation-form");
  await fireEvent.changeText(screen.getByLabelText(t("reservations:new.guest.name")), "Anna");
  await act(async () => expoRouter.navigate("/layout" as never));
  const sheet = await screen.findByTestId("new-reservation-unsaved");
  await fireEvent.press(
    within(sheet).getByRole("button", { name: t("reservations:new.unsaved.leave") }),
  );
  expect(await screen.findByText("Page Sala")).toBeOnTheScreen();

  await act(async () => expoRouter.navigate("/" as never));
  expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
  expect(screen.queryByTestId("new-reservation-unsaved")).toBeNull();
  expect(view.router.getPathname()).toBe("/");
  jest.useRealTimers();
});

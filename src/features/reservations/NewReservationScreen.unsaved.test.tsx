/**
 * Task 05-06: the unsaved-form guard of NewReservationScreen (docs/tasks/05-new-reservation-06-unsaved-guard.md
 * AC 1, 2, 3, 5). Own file on purpose: NewReservationScreen.test.tsx has a web block that does not
 * restore `Platform.OS` / `document`; the web block here restores both.
 *
 * Assumed behaviour of `NewReservationScreen` (no new props):
 *  - The form is dirty once the user changed a field (the form already reports `onDirtyChange`).
 *    Switching walk-in / booking on an untouched form is not a change.
 *  - While dirty, `usePreventRemove` (expo-router) blocks every way out of the route: back arrow,
 *    Annulla, Esc, scrim, close button, and a navigation to another tab / sidebar entry
 *    (`router.navigate('/')`, `router.navigate('/layout')`, as `AppShell` does). Instead a
 *    `FormSheet` with testID `new-reservation-unsaved` opens, holding two buttons whose names are
 *    the i18n keys `reservations:new.unsaved.stay` ("Continua a modificare") and
 *    `reservations:new.unsaved.leave` ("Esci senza salvare"). Stay closes the sheet only; leave
 *    dispatches the blocked action (where the user was heading).
 *  - Esc with the guard open closes only the guard (topmost dialog).
 *  - A successful save never asks. An untouched form leaves at once.
 * The `beforeunload` listener is `useBeforeUnload` (own test, and e2e); on Jest's native platform
 * it is a no-op, so it is not asserted here.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router as expoRouter } from "expo-router";

import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  createdItem,
  dashboardBody,
  mockCreateReservation,
  mockDashboard,
} from "@/test/reservationHandlers";
import {
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  mockSetupApi,
  rollingShift,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";
import { installWebDocument } from "@/test/webKeyboard";

import { NewReservationScreen } from "./NewReservationScreen";
import { ReservationDetailScreen } from "./ReservationDetailScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));
const globals = globalThis as unknown as Record<string, unknown>;

// Thursday 2026-12-03, 19:10 in Rome (UTC+1).
const NOW = new Date("2026-12-03T18:10:00Z");
const SHIFTS = [rollingShift({ dayOfWeek: 4 }), rollingShift({ dayOfWeek: 5 })];

const routes = {
  index: pageStub("Oggi"),
  layout: pageStub("Sala"),
  "reservations/new": NewReservationScreen,
  "reservations/[code]/index": ReservationDetailScreen,
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  mockSetupApi({
    shifts: SHIFTS,
    areas: [areaFixture, counterAreaFixture],
    tables: [tableFixture, counterTableFixture],
  });
  mockDashboard(dashboardBody({}, []));
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

async function openFromOggi() {
  const view = await renderRoutesWithSession(routes, "/");
  await act(async () => expoRouter.push("/reservations/new"));
  await screen.findByTestId("new-reservation-form");
  return view;
}
async function openDirect() {
  const view = await renderRoutesWithSession(routes, "/reservations/new");
  await screen.findByTestId("new-reservation-form");
  return view;
}

const nameInput = () => screen.getByLabelText(t("reservations:new.guest.name"));
const guard = () => screen.queryByTestId("new-reservation-unsaved");
const stay = () =>
  within(screen.getByTestId("new-reservation-unsaved")).getByRole("button", {
    name: t("reservations:new.unsaved.stay"),
  });
const leave = () =>
  within(screen.getByTestId("new-reservation-unsaved")).getByRole("button", {
    name: t("reservations:new.unsaved.leave"),
  });
const typeName = () => fireEvent.changeText(nameInput(), "Anna");
const walkInMode = () =>
  within(screen.getByTestId("new-reservation-mode")).getByRole("radio", {
    name: t("reservations:new.mode.walkIn"),
  });
const bookingMode = () =>
  within(screen.getByTestId("new-reservation-mode")).getByRole("radio", {
    name: t("reservations:new.mode.booking"),
  });

type Exit = {
  name: string;
  /** Where the user is heading and what that page prints. */
  path: string;
  page: string;
  go: () => Promise<void>;
};
const goTab = (path: string) => () => act(async () => expoRouter.navigate(path as never));

describe("unsaved guard below 1024 px", () => {
  beforeEach(async () => {
    await setWidth(375);
  });

  const exits: Exit[] = [
    {
      name: "the back arrow",
      path: "/",
      page: "Page Oggi",
      go: () => fireEvent.press(screen.getByRole("button", { name: t("reservations:new.back") })),
    },
    { name: "a tab change to Oggi", path: "/", page: "Page Oggi", go: goTab("/") },
    { name: "a tab change to Sala", path: "/layout", page: "Page Sala", go: goTab("/layout") },
  ];

  describe.each(exits)("$name", ({ path, page, go }) => {
    it("an untouched form leaves at once", async () => {
      const view = await openFromOggi();
      await go();
      expect(await screen.findByText(page)).toBeOnTheScreen();
      expect(guard()).toBeNull();
      expect(view.router.getPathname()).toBe(path);
    });

    it("after typing a name it opens the guard and stays on the form", async () => {
      const view = await openFromOggi();
      await typeName();
      await go();
      expect(await screen.findByTestId("new-reservation-unsaved")).toBeOnTheScreen();
      expect(leave()).toBeOnTheScreen();
      expect(stay()).toBeOnTheScreen();
      expect(view.router.getPathname()).toBe("/reservations/new");
      expect(screen.queryByText(page)).toBeNull();
    });

    it("Continua a modificare keeps the input and the route", async () => {
      const view = await openFromOggi();
      await typeName();
      await go();
      await screen.findByTestId("new-reservation-unsaved");
      await fireEvent.press(stay());
      await settle();
      expect(guard()).toBeNull();
      expect(nameInput()).toHaveDisplayValue("Anna");
      expect(view.router.getPathname()).toBe("/reservations/new");
    });

    it("Esci senza salvare goes where the user was heading", async () => {
      const view = await openFromOggi();
      await typeName();
      await go();
      await screen.findByTestId("new-reservation-unsaved");
      await fireEvent.press(leave());
      expect(await screen.findByText(page)).toBeOnTheScreen();
      expect(guard()).toBeNull();
      expect(screen.queryByTestId("new-reservation-form")).toBeNull();
      expect(view.router.getPathname()).toBe(path);
    });
  });

  it("the guard can be raised again after Continua a modificare", async () => {
    await openFromOggi();
    await typeName();
    const back = () => screen.getByRole("button", { name: t("reservations:new.back") });
    await fireEvent.press(back());
    await screen.findByTestId("new-reservation-unsaved");
    await fireEvent.press(stay());
    await settle();
    await fireEvent.press(back());
    expect(await screen.findByTestId("new-reservation-unsaved")).toBeOnTheScreen();
    await fireEvent.press(leave());
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
  });

  it("after a direct load Esci senza salvare from the back arrow lands on /", async () => {
    const view = await openDirect();
    await typeName();
    await fireEvent.press(screen.getByRole("button", { name: t("reservations:new.back") }));
    await screen.findByTestId("new-reservation-unsaved");
    await fireEvent.press(leave());
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(view.router.getPathname()).toBe("/");
  });

  it("switching walk-in and booking on an untouched form never asks", async () => {
    const view = await openFromOggi();
    await fireEvent.press(walkInMode());
    await fireEvent.press(bookingMode());
    await fireEvent.press(walkInMode());
    await fireEvent.press(screen.getByRole("button", { name: t("reservations:new.back") }));
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(guard()).toBeNull();
    expect(view.router.getPathname()).toBe("/");
  });

  it("a successful save opens the detail without asking", async () => {
    mockCreateReservation((body) => createdItem(body, { code: "S4V3D1" }));
    const view = await openFromOggi();
    await fireEvent.press(screen.getByTestId("new-reservation-slot-2000"));
    await fireEvent.changeText(nameInput(), "Anna Verdi");
    await fireEvent.changeText(
      within(screen.getByTestId("new-reservation-phone")).getByLabelText(
        t("reservations:new.guest.phone"),
      ),
      "333 123 4567",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: t("reservations:new.submit.booking") }),
    );

    expect(await screen.findByTestId("reservation-detail")).toHaveTextContent("S4V3D1", {
      exact: false,
    });
    expect(guard()).toBeNull();
    expect(view.router.getPathname()).toBe("/reservations/S4V3D1");
  });

  it("a walk-in save opens the detail without asking", async () => {
    mockCreateReservation((body) => createdItem(body, { code: "W4LK1N" }));
    const view = await openFromOggi();
    await fireEvent.press(walkInMode());
    await typeName();
    await fireEvent.press(
      screen.getByRole("button", { name: t("reservations:new.submit.walkIn") }),
    );
    expect(await screen.findByTestId("reservation-detail")).toBeOnTheScreen();
    expect(guard()).toBeNull();
    expect(view.router.getPathname()).toBe("/reservations/W4LK1N");
  });
});

describe("unsaved guard from 1024 px on the web", () => {
  let doc: ReturnType<typeof installWebDocument>["doc"];

  beforeEach(async () => {
    doc = installWebDocument().doc;
    await setWidth(1280);
  });
  afterEach(async () => {
    // The session provider cleans up on `document`: unmount before it goes away.
    await screen.unmount();
    delete globals.document;
    delete globals.window;
    jest.restoreAllMocks();
  });

  const pressEscape = () =>
    act(async () => {
      doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    });
  const dialog = () => screen.getByTestId("new-reservation-dialog");

  const exits: Exit[] = [
    { name: "Esc", path: "/", page: "Page Oggi", go: pressEscape },
    {
      name: "Annulla",
      path: "/",
      page: "Page Oggi",
      go: () =>
        fireEvent.press(
          within(dialog()).getByRole("button", { name: t("reservations:new.cancel") }),
        ),
    },
    {
      name: "the scrim",
      path: "/",
      page: "Page Oggi",
      go: () => fireEvent.press(screen.getByTestId("new-reservation-scrim")),
    },
    {
      name: "the close button",
      path: "/",
      page: "Page Oggi",
      go: () =>
        fireEvent.press(within(dialog()).getByRole("button", { name: t("common:sheet.close") })),
    },
    { name: "a sidebar entry to Sala", path: "/layout", page: "Page Sala", go: goTab("/layout") },
  ];

  describe.each(exits)("$name", ({ path, page, go }) => {
    it("an untouched form leaves at once", async () => {
      const view = await openFromOggi();
      await go();
      expect(await screen.findByText(page)).toBeOnTheScreen();
      expect(guard()).toBeNull();
      expect(view.router.getPathname()).toBe(path);
    });

    it("after typing a name it opens the guard and keeps the route", async () => {
      const view = await openFromOggi();
      await typeName();
      await go();
      expect(await screen.findByTestId("new-reservation-unsaved")).toBeOnTheScreen();
      expect(view.router.getPathname()).toBe("/reservations/new");
    });

    it("Continua a modificare keeps the input and the route", async () => {
      const view = await openFromOggi();
      await typeName();
      await go();
      await screen.findByTestId("new-reservation-unsaved");
      await fireEvent.press(stay());
      await settle();
      expect(guard()).toBeNull();
      expect(nameInput()).toHaveDisplayValue("Anna");
      expect(view.router.getPathname()).toBe("/reservations/new");
    });

    it("Esci senza salvare goes where the user was heading", async () => {
      const view = await openFromOggi();
      await typeName();
      await go();
      await screen.findByTestId("new-reservation-unsaved");
      await fireEvent.press(leave());
      expect(await screen.findByText(page)).toBeOnTheScreen();
      expect(guard()).toBeNull();
      expect(view.router.getPathname()).toBe(path);
    });
  });

  it("Esc while the guard is open closes only the guard", async () => {
    const view = await openFromOggi();
    await typeName();
    await pressEscape();
    await screen.findByTestId("new-reservation-unsaved");

    await pressEscape();
    await settle();
    expect(guard()).toBeNull();
    expect(screen.getByTestId("new-reservation-form")).toBeOnTheScreen();
    expect(nameInput()).toHaveDisplayValue("Anna");
    expect(view.router.getPathname()).toBe("/reservations/new");

    // With the guard gone Esc asks again: the form was not left behind.
    await pressEscape();
    expect(await screen.findByTestId("new-reservation-unsaved")).toBeOnTheScreen();
  });

  it("switching walk-in and booking on an untouched form never asks", async () => {
    await openFromOggi();
    await fireEvent.press(walkInMode());
    await fireEvent.press(bookingMode());
    await pressEscape();
    expect(await screen.findByText("Page Oggi")).toBeOnTheScreen();
    expect(guard()).toBeNull();
  });

  it("a successful save opens the detail without asking", async () => {
    mockCreateReservation((body) => createdItem(body, { code: "D1AL0G" }));
    const view = await openFromOggi();
    await fireEvent.press(walkInMode());
    await typeName();
    await fireEvent.press(
      within(dialog()).getByRole("button", { name: t("reservations:new.submit.walkIn") }),
    );
    expect(await screen.findByTestId("reservation-detail")).toBeOnTheScreen();
    expect(guard()).toBeNull();
    expect(view.router.getPathname()).toBe("/reservations/D1AL0G");
    await settle();
  });
});

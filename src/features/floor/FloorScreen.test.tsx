/**
 * Task 03-06: FloorScreen, list and states (docs/tasks/03-setup-06-floor.md, chapter 03 Shared
 * conventions). Forms are covered in AreaForm.test.tsx and TableForm.test.tsx; all three render
 * the screen, so no prop of the form components is dictated.
 *
 * Contract of `src/features/floor/FloorScreen.tsx` (named export `FloorScreen`, no props; the
 * route `app/(app)/layout.tsx` renders it):
 *  - Root container `testID="floor-screen"`, always rendered (also while loading / on error).
 *  - Data: `useAreas()` and `useTables()` (./api). Role: `useRole()`; `canEdit` is false while
 *    `/me` loads.
 *  - Loading: `LoadingState` (role progressbar named `common:state.loading`).
 *  - Error (5xx on either list): `ErrorState` (text `common:state.error`, the problem `traceId`
 *    visible, button `common:state.retry` that refetches).
 *  - Offline (network error on a list): `OfflineBanner` (text `common:state.offline`).
 *  - Empty (no areas): `EmptyState` with title text `floor:empty.title`; OWNER also gets a button
 *    named `floor:area.add` that opens the area sheet.
 *  - List: areas sorted by `sortOrder`; each area `testID="floor-area-<id>"`, each table
 *    `testID="floor-table-<id>"`, in document order: area, its tables (sorted by `sortOrder`),
 *    next area. Area row text includes `floor:area.tableCount` (`count`); table row text includes
 *    the label, `floor:table.seats` (`min`, `max`) for kind TABLE, and for kind COUNTER
 *    `floor:table.counterSeats` (`seats` = maxSeats) plus `floor:table.maxPerParty` (`max`) when
 *    `maxPartySize` is set. An inactive table also shows `floor:table.inactive` (active ones do
 *    not).
 *  - OWNER controls: button `floor:area.add` and button `floor:table.add` (screen level), a menu
 *    button `floor:area.menu` inside each area row and `floor:table.menu` inside each table row.
 *    Non-OWNER (or role loading): none of these exist, `ReadOnlyNotice` (`common:state.readOnly`)
 *    is shown and nothing opens a sheet.
 *  - A `403 FORBIDDEN` from a mutation: `ReadOnlyNotice` appears and `['me']` is invalidated
 *    (GET /me is requested again).
 *
 * floor.json (it and en) keys used by the three test files: title, empty.title, area.add,
 * area.menu, area.tableCount, area.kind.{INDOOR,OUTDOOR,COUNTER}, area.form.{createTitle,
 * editTitle,name,kind,bookableOnline}, area.delete.{title,confirm}, table.add, table.menu,
 * table.seats, table.counterSeats, table.maxPerParty, table.inactive, table.kind.{TABLE,COUNTER},
 * table.form.{createTitle,editTitle,area,label,kind,minSeats,maxSeats,maxPartySize,active,
 * forceApply}, table.delete.{title,confirm}, menu.{edit,delete}, form.{save,cancel},
 * errors.{AREA_IN_USE,TABLE_HAS_FUTURE_RESERVATIONS}; common.json: errors.* already planned in
 * 03-03 (CONCURRENT_MODIFICATION, FORBIDDEN, NOT_FOUND, generic), state.*, sheet.close.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { i18n } from "@/i18n";
import { settle } from "@/test/act";
import { spyOnFocus } from "@/test/focusSpy";
import { duplicates, nameContaining, nameStarting } from "@/test/names";
import { problem } from "@/test/problem";
import { renderWithSession } from "@/test/renderWithSession";
import {
  type Table,
  SETUP_URLS,
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  intercept,
  mockSetupApi,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { FloorScreen } from "./FloorScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

// Row action names include the item name (A-6): match the key's prefix, not the whole phrase.
const menuName = (kind: "area" | "table") => nameStarting(t(`floor:${kind}.menu`, { name: "" }));
const menuItem = (item: "edit" | "delete") => nameStarting(t(`floor:menu.${item}`, { name: "" }));

const ID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const idsOf = () =>
  screen
    .getAllByTestId(new RegExp(`^floor-(area|table)-${ID_PATTERN}$`))
    .map((el) => String(el.props.testID));

beforeEach(async () => {
  await setWidth(375);
});

describe("FloorScreen list", () => {
  it("shows areas by sortOrder, each followed by its tables by sortOrder", async () => {
    const second: Table = {
      ...tableFixture,
      id: "bbbbbbbb-0000-4000-8000-000000000009",
      label: "T0",
      sortOrder: 0,
    };
    mockSetupApi({
      areas: [counterAreaFixture, areaFixture],
      tables: [counterTableFixture, { ...tableFixture, sortOrder: 1 }, second],
    });
    await renderWithSession(<FloorScreen />);
    await screen.findByTestId(`floor-area-${areaFixture.id}`);
    expect(screen.getByTestId("floor-screen")).toBeOnTheScreen();
    expect(idsOf()).toEqual([
      `floor-area-${areaFixture.id}`,
      `floor-table-${second.id}`,
      `floor-table-${tableFixture.id}`,
      `floor-area-${counterAreaFixture.id}`,
      `floor-table-${counterTableFixture.id}`,
    ]);
  });

  it("describes areas and tables", async () => {
    const inactive: Table = {
      ...tableFixture,
      id: "bbbbbbbb-0000-4000-8000-000000000008",
      label: "T7",
      active: false,
      sortOrder: 5,
    };
    mockSetupApi({
      tables: [tableFixture, inactive, { ...counterTableFixture, maxSeats: 10, maxPartySize: 4 }],
    });
    await renderWithSession(<FloorScreen />);
    const area = await screen.findByTestId(`floor-area-${areaFixture.id}`);
    expect(area).toHaveTextContent(areaFixture.name, { exact: false });
    expect(area).toHaveTextContent(t("floor:area.tableCount", { count: 2 }), { exact: false });

    const table = screen.getByTestId(`floor-table-${tableFixture.id}`);
    expect(table).toHaveTextContent("T1", { exact: false });
    expect(table).toHaveTextContent(t("floor:table.seats", { min: 2, max: 4 }), { exact: false });
    expect(table).not.toHaveTextContent(t("floor:table.inactive"), { exact: false });

    expect(screen.getByTestId(`floor-table-${inactive.id}`)).toHaveTextContent(
      t("floor:table.inactive"),
      { exact: false },
    );

    const counter = screen.getByTestId(`floor-table-${counterTableFixture.id}`);
    expect(counter).toHaveTextContent(counterTableFixture.label, { exact: false });
    expect(counter).toHaveTextContent(t("floor:table.counterSeats", { seats: 10 }), {
      exact: false,
    });
    expect(counter).toHaveTextContent(t("floor:table.maxPerParty", { max: 4 }), { exact: false });
  });

  it("an OWNER sees the add buttons and a menu on every row", async () => {
    mockSetupApi();
    await renderWithSession(<FloorScreen />);
    const area = await screen.findByTestId(`floor-area-${areaFixture.id}`);
    expect(screen.getByRole("button", { name: t("floor:area.add") })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: t("floor:table.add") })).toBeOnTheScreen();
    expect(within(area).getByRole("button", { name: menuName("area") })).toBeOnTheScreen();
    expect(
      within(screen.getByTestId(`floor-table-${tableFixture.id}`)).getByRole("button", {
        name: menuName("table"),
      }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
  });
});

describe("FloorScreen states", () => {
  it("shows the loading state until the lists arrive", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.areas, async () => {
      await gate;
      return undefined;
    });
    await renderWithSession(<FloorScreen />);
    expect(screen.getByTestId("floor-screen")).toBeOnTheScreen();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    release();
    await screen.findByTestId(`floor-area-${areaFixture.id}`);
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the error state with the trace id and retries", async () => {
    mockSetupApi();
    const calls = intercept("get", SETUP_URLS.areas, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-floor-1" }) : undefined,
    );
    await renderWithSession(<FloorScreen />);
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/trace-floor-1/)).toBeOnTheScreen();
    expect(screen.queryByTestId(`floor-area-${areaFixture.id}`)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await screen.findByTestId(`floor-area-${areaFixture.id}`);
    expect(calls.n).toBe(2);
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("shows the error state when the tables cannot be read", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.tables, () => problem(503, "UNAVAILABLE"));
    await renderWithSession(<FloorScreen />);
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: t("common:state.retry") })).toBeOnTheScreen();
  });

  it("shows the offline banner on a network error", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.areas, () => HttpResponse.error());
    await renderWithSession(<FloorScreen />);
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.queryByTestId(`floor-area-${areaFixture.id}`)).toBeNull();
  });

  it("shows the empty state with an add button for the OWNER", async () => {
    mockSetupApi({ areas: [], tables: [] });
    await renderWithSession(<FloorScreen />);
    expect(await screen.findByText(t("floor:empty.title"))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: t("floor:area.add") }));
    expect(await screen.findByTestId("form-sheet")).toBeOnTheScreen();
  });

  it("shows the empty state to a non-OWNER without add button, with the notice", async () => {
    mockSetupApi({ areas: [], tables: [] });
    await renderWithSession(<FloorScreen />, { roles: "STAFF" });
    expect(await screen.findByText(t("floor:empty.title"))).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    expect(screen.queryByRole("button", { name: t("floor:area.add") })).toBeNull();
  });
});

describe("FloorScreen read-only", () => {
  it.each(["MANAGER", "STAFF"] as const)(
    "%s sees the list and the notice, no add button, no menu, no sheet",
    async (role) => {
      mockSetupApi();
      await renderWithSession(<FloorScreen />, { roles: role });
      await screen.findByTestId(`floor-area-${areaFixture.id}`);
      await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
      expect(screen.getByTestId(`floor-table-${tableFixture.id}`)).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: t("floor:area.add") })).toBeNull();
      expect(screen.queryByRole("button", { name: t("floor:table.add") })).toBeNull();
      expect(screen.queryByRole("button", { name: menuName("area") })).toBeNull();
      expect(screen.queryByRole("button", { name: menuName("table") })).toBeNull();
      expect(screen.queryByTestId("form-sheet")).toBeNull();
    },
  );

  it("offers no controls while the role is still loading", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await renderWithSession(<FloorScreen />, { roles: "OWNER", meGate });
    await screen.findByTestId(`floor-area-${areaFixture.id}`);
    await settle(20);
    expect(screen.queryByRole("button", { name: t("floor:area.add") })).toBeNull();
    expect(screen.queryByRole("button", { name: menuName("area") })).toBeNull();
    release();
    expect(await screen.findByRole("button", { name: t("floor:area.add") })).toBeOnTheScreen();
  });

  it("a 403 FORBIDDEN from a mutation shows the notice and refetches /me", async () => {
    mockSetupApi();
    intercept("delete", `${SETUP_URLS.areas}/:id`, () => problem(403, "FORBIDDEN"));
    const { meCalls } = await renderWithSession(<FloorScreen />);
    const area = await screen.findByTestId(`floor-area-${areaFixture.id}`);
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(meCalls.n).toBe(1);

    await fireEvent.press(within(area).getByRole("button", { name: menuName("area") }));
    await fireEvent.press(screen.getByRole("button", { name: menuItem("delete") }));
    const sheet = await screen.findByTestId("form-sheet");
    await fireEvent.press(
      within(sheet).getByRole("button", { name: t("floor:area.delete.confirm") }),
    );

    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    await waitFor(() => expect(meCalls.n).toBeGreaterThanOrEqual(2));
  });
});

describe("FloorScreen row actions (chapter 03 QA A-6)", () => {
  const labelOf = (el: { props: Record<string, unknown> }) => String(el.props.accessibilityLabel);
  const buttonNames = () => screen.getAllByRole("button").map(labelOf);

  it("gives every row action button a unique accessible name that holds the item name", async () => {
    mockSetupApi();
    await renderWithSession(<FloorScreen />);
    const area = await screen.findByTestId(`floor-area-${areaFixture.id}`);
    const counter = screen.getByTestId(`floor-area-${counterAreaFixture.id}`);
    const table = screen.getByTestId(`floor-table-${tableFixture.id}`);
    const counterTable = screen.getByTestId(`floor-table-${counterTableFixture.id}`);

    expect(duplicates(buttonNames())).toEqual([]);
    expect(
      within(area).getByRole("button", { name: nameContaining(areaFixture.name) }),
    ).toBeOnTheScreen();
    expect(
      within(counter).getByRole("button", { name: nameContaining(counterAreaFixture.name) }),
    ).toBeOnTheScreen();
    expect(
      within(table).getByRole("button", { name: nameContaining(tableFixture.label) }),
    ).toBeOnTheScreen();
    expect(
      within(counterTable).getByRole("button", { name: nameContaining(counterTableFixture.label) }),
    ).toBeOnTheScreen();
  });

  it("keeps the names unique and tied to the item while an area menu is open", async () => {
    mockSetupApi();
    await renderWithSession(<FloorScreen />);
    const area = await screen.findByTestId(`floor-area-${areaFixture.id}`);
    await fireEvent.press(within(area).getByRole("button", { name: menuName("area") }));
    expect(duplicates(buttonNames())).toEqual([]);
    for (const item of ["edit", "delete"] as const)
      expect(labelOf(screen.getByRole("button", { name: menuItem(item) }))).toContain(
        areaFixture.name,
      );
  });
});

describe("FloorScreen focus after the first area (chapter 03 QA A-3)", () => {
  it("moves focus to the new area's row or its heading, not nowhere", async () => {
    const focus = await spyOnFocus();
    const api = mockSetupApi({ areas: [], tables: [] });
    await renderWithSession(<FloorScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: t("floor:area.add") }));
    const sheet = await screen.findByTestId("form-sheet");
    await fireEvent.changeText(within(sheet).getByLabelText(t("floor:area.form.name")), "Terrazza");
    focus.clear();
    await fireEvent.press(within(sheet).getByRole("button", { name: t("floor:form.save") }));
    await waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
    const created = api.state.areas.find((a) => a.name === "Terrazza");
    expect(created).toBeDefined();
    const rowId = `floor-area-${created?.id}`;
    await screen.findByTestId(rowId);

    // The opener (the empty state button) is gone: the screen itself must name the target, which
    // is the area row, its heading or one of its controls.
    await waitFor(() => {
      const targets = focus.focused();
      expect(targets.length).toBeGreaterThan(0);
      const last = targets[targets.length - 1];
      const label = String(last.accessibilityLabel ?? "");
      const text = String(last.children ?? "");
      expect(
        last.testID === rowId ||
          (last.accessibilityRole === "header" && text === "Terrazza") ||
          label.includes("Terrazza"),
      ).toBe(true);
    });
  });
});

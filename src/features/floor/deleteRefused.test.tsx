/**
 * Task 05b-12: deleting tables and areas that were used (BD-14, BD-02; real backend answers in
 * docs/tasks/05b-fixes-12-delete-layout.md, Findings). Driven through `FloorScreen` (OWNER).
 *
 * Contract assumed from the task (names to confirm with frontend-dev, copy is never asserted):
 *  - `classifyFailure`: `409 CONFLICT` -> `{ kind: "pastReservations" }`;
 *    `409 TABLE_HAS_FUTURE_RESERVATIONS` -> `{ kind: "futureReservations", reservationCodes }`
 *    where the codes are the strings of the untyped `extras.reservationCodes` (else `[]`).
 *  - Table delete refused (future or past): the sheet stays open with ONE role alert inside it
 *    (future: it lists the codes) and a button named `floor:table.delete.deactivate` that sends
 *    `PATCH /tables/{id}?force=true` `{ active: false, version }`. Success closes the sheet,
 *    `floor-status` is announced and the row shows `floor:table.inactive`.
 *  - Area delete confirmation shows `floor:area.delete.impact` with `{ tables, shifts }`
 *    (counts from the cached tables of the area and shifts whose `areaId` is the area).
 *  - `409 AREA_IN_USE`: the sheet stays open with one alert, the area is kept, nothing else sent.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { i18n } from "@/i18n";
import { ApiProblemError } from "@/features/setup/apiProblem";
import { problem } from "@/test/problem";
import { nameStarting } from "@/test/names";
import { renderWithSession } from "@/test/renderWithSession";
import {
  SETUP_URLS,
  areaFixture,
  areaShift,
  counterAreaFixture,
  counterTableFixture,
  intercept,
  mockSetupApi,
  shiftFixture,
  tableFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { classifyFailure } from "./api";
import { FloorScreen } from "./FloorScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

beforeEach(async () => {
  await setWidth(375);
});

const sheet = () => screen.getByTestId("form-sheet");
const closed = () => waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
const deactivate = () =>
  within(sheet()).getByRole("button", { name: t("floor:table.delete.deactivate") });

async function renderFloor(options: Parameters<typeof mockSetupApi>[0] = {}) {
  const api = mockSetupApi(options);
  await renderWithSession(<FloorScreen />);
  await screen.findByTestId(`floor-table-${tableFixture.id}`);
  return api;
}

async function openDelete(kind: "table" | "area", id: string) {
  const row = screen.getByTestId(`floor-${kind}-${id}`);
  await fireEvent.press(
    within(row).getByRole("button", { name: nameStarting(t(`floor:${kind}.menu`, { name: "" })) }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: nameStarting(t("floor:menu.delete", { name: "" })) }),
  );
  await screen.findByTestId("form-sheet");
}

async function confirmDelete(kind: "table" | "area") {
  await fireEvent.press(
    within(sheet()).getByRole("button", { name: t(`floor:${kind}.delete.confirm`) }),
  );
}

const tableQuestion = () => t("floor:table.delete.message", { label: tableFixture.label });
const areaQuestion = () => t("floor:area.delete.message", { name: areaFixture.name });
const text = (value: string) => within(sheet()).queryByText(value, { exact: false });

const refuseTableFuture = () =>
  intercept("delete", `${SETUP_URLS.tables}/:id`, () =>
    problem(409, "TABLE_HAS_FUTURE_RESERVATIONS", {
      reservationCodes: ["QJPNFQ", "ZZ99AB"],
      title: "Conflitto",
      detail: "Il tavolo ha prenotazioni future.",
    }),
  );
const refuseTablePast = () =>
  intercept("delete", `${SETUP_URLS.tables}/:id`, () =>
    problem(409, "CONFLICT", {
      title: "Conflitto",
      detail: "L'operazione è in conflitto con lo stato attuale della risorsa.",
    }),
  );

describe("classifyFailure (AC 1)", () => {
  const error = (status: number, body: Record<string, unknown>) =>
    new ApiProblemError(status, { traceId: "t-1", ...body });

  it("409 CONFLICT is the past-reservations case, not generic", () => {
    expect(classifyFailure(error(409, { code: "CONFLICT" }))).toMatchObject({
      kind: "pastReservations",
    });
  });

  it("keeps the reservation codes of TABLE_HAS_FUTURE_RESERVATIONS", () => {
    expect(
      classifyFailure(
        error(409, { code: "TABLE_HAS_FUTURE_RESERVATIONS", reservationCodes: ["QJPNFQ"] }),
      ),
    ).toEqual({ kind: "futureReservations", reservationCodes: ["QJPNFQ"] });
  });

  it("validates the untyped codes: only strings survive, anything else gives []", () => {
    const code = "TABLE_HAS_FUTURE_RESERVATIONS";
    expect(
      classifyFailure(error(409, { code, reservationCodes: ["AAAAAA", 3, null, "BBBBBB"] })),
    ).toMatchObject({ kind: "futureReservations", reservationCodes: ["AAAAAA", "BBBBBB"] });
    for (const reservationCodes of ["QJPNFQ", { a: 1 }, 7, null, undefined])
      expect(classifyFailure(error(409, { code, reservationCodes }))).toMatchObject({
        kind: "futureReservations",
        reservationCodes: [],
      });
  });

  it("leaves the other cases as they were", () => {
    expect(classifyFailure(error(409, { code: "CONCURRENT_MODIFICATION" })).kind).toBe("conflict");
    expect(classifyFailure(error(409, { code: "AREA_IN_USE" })).kind).toBe("areaInUse");
    expect(classifyFailure(error(500, { code: "INTERNAL" })).kind).toBe("generic");
  });
});

describe("table delete refused (AC 2, 6)", () => {
  it("future reservations: stays open, one alert lists the codes, offers Disattiva", async () => {
    const api = await renderFloor();
    refuseTableFuture();
    await openDelete("table", tableFixture.id);
    expect(text(tableQuestion())).not.toBeNull();
    await confirmDelete("table");

    const alert = await within(sheet()).findByRole("alert");
    expect(within(sheet()).getAllByRole("alert")).toHaveLength(1);
    expect(alert).toHaveTextContent("QJPNFQ", { exact: false });
    expect(alert).toHaveTextContent("ZZ99AB", { exact: false });
    expect(deactivate()).toBeOnTheScreen();
    expect(text(tableQuestion())).toBeNull();
    expect(api.requestsTo("PATCH", `/tables/${tableFixture.id}`)).toHaveLength(0);
  });

  it("future reservations: Disattiva sends the forced PATCH, closes, announces, marks inactive", async () => {
    const api = await renderFloor();
    refuseTableFuture();
    await openDelete("table", tableFixture.id);
    await confirmDelete("table");
    await within(sheet()).findByRole("alert");
    await fireEvent.press(deactivate());
    await closed();

    const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(patches).toHaveLength(1);
    expect(patches[0].query).toEqual({ force: "true" });
    expect(patches[0].body).toEqual({ active: false, version: tableFixture.version });
    const status = screen.getByTestId("floor-status");
    expect(status).not.toHaveTextContent("");
    expect(status).not.toHaveTextContent(t("floor:status.deleted"), { exact: false });
    expect(
      within(screen.getByTestId(`floor-table-${tableFixture.id}`)).getByText(
        t("floor:table.inactive"),
      ),
    ).toBeOnTheScreen();
    expect(api.state.tables.map((x) => x.id)).toContain(tableFixture.id);
  });

  it("past reservations (409 CONFLICT): same sheet, alert and Disattiva", async () => {
    const api = await renderFloor();
    refuseTablePast();
    await openDelete("table", tableFixture.id);
    expect(text(tableQuestion())).not.toBeNull();
    await confirmDelete("table");

    await within(sheet()).findByRole("alert");
    expect(within(sheet()).getAllByRole("alert")).toHaveLength(1);
    expect(text(tableQuestion())).toBeNull();
    // Not the generic retry message: a retry never works (BD-14).
    expect(within(sheet()).queryByText(t("common:errors.generic"), { exact: false })).toBeNull();
    await fireEvent.press(deactivate());
    await closed();
    const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(patches).toHaveLength(1);
    expect(patches[0].query).toEqual({ force: "true" });
    expect(patches[0].body).toEqual({ active: false, version: tableFixture.version });
  });

  it("409 CONCURRENT_MODIFICATION on the PATCH shows the reload message and stays open", async () => {
    await renderFloor();
    refuseTablePast();
    intercept("patch", `${SETUP_URLS.tables}/:id`, () => problem(409, "CONCURRENT_MODIFICATION"));
    await openDelete("table", tableFixture.id);
    await confirmDelete("table");
    await within(sheet()).findByRole("alert");
    await fireEvent.press(deactivate());
    await waitFor(() =>
      expect(within(sheet()).getByTestId("floor-form-error")).toHaveTextContent(
        t("common:errors.CONCURRENT_MODIFICATION"),
        { exact: false },
      ),
    );
    expect(within(sheet()).getAllByRole("alert").length).toBe(1);
  });

  it("offline on the PATCH shows the offline banner and keeps the sheet", async () => {
    await renderFloor();
    refuseTablePast();
    intercept("patch", `${SETUP_URLS.tables}/:id`, () => HttpResponse.error());
    await openDelete("table", tableFixture.id);
    await confirmDelete("table");
    await within(sheet()).findByRole("alert");
    await fireEvent.press(deactivate());
    expect(await within(sheet()).findByText(t("common:state.offline"))).toBeOnTheScreen();
  });
});

describe("area delete (AC 3, 4, 5)", () => {
  const secondTable = { ...tableFixture, id: "bbbbbbbb-0000-4000-8000-000000000009", label: "T2" };
  const data = {
    areas: [areaFixture, counterAreaFixture],
    tables: [tableFixture, secondTable, counterTableFixture],
    // 1 shift of the area, 1 of the other area, 1 for every area (not deleted with it).
    shifts: [areaShift(areaFixture.id), areaShift(counterAreaFixture.id), shiftFixture],
  };

  it("the confirmation says how many tables and shifts go with the area", async () => {
    await renderFloor(data);
    await openDelete("area", areaFixture.id);
    expect(sheet()).toHaveTextContent(t("floor:area.delete.impact", { tables: 2, shifts: 1 }), {
      exact: false,
    });
  });

  it("counts the other area with its own numbers", async () => {
    await renderFloor(data);
    await openDelete("area", counterAreaFixture.id);
    expect(sheet()).toHaveTextContent(t("floor:area.delete.impact", { tables: 1, shifts: 1 }), {
      exact: false,
    });
  });

  it("AREA_IN_USE: the sheet stays open with one alert, the area is kept, nothing else is sent", async () => {
    const api = await renderFloor(data);
    intercept("delete", `${SETUP_URLS.areas}/:id`, () =>
      problem(409, "AREA_IN_USE", {
        title: "Area in uso",
        detail: "L'area ha tavoli con prenotazioni future o con storico prenotazioni.",
      }),
    );
    await openDelete("area", areaFixture.id);
    const impact = t("floor:area.delete.impact", { tables: 2, shifts: 1 });
    const confirmName = t("floor:area.delete.confirm");
    expect(text(areaQuestion())).not.toBeNull();
    expect(text(impact)).not.toBeNull();
    expect(within(sheet()).getByRole("button", { name: confirmName })).toBeOnTheScreen();
    await confirmDelete("area");

    await within(sheet()).findByRole("alert");
    expect(within(sheet()).getAllByRole("alert")).toHaveLength(1);
    expect(text(areaQuestion())).toBeNull();
    expect(text(impact)).toBeNull();
    expect(within(sheet()).queryByRole("button", { name: confirmName })).toBeNull();
    expect(within(sheet()).getByRole("button", { name: t("floor:form.cancel") })).toBeOnTheScreen();
    expect(api.requestsTo("PATCH", "/tables")).toHaveLength(0);
    expect(api.requestsTo("PATCH", `/areas/${areaFixture.id}`)).toHaveLength(0);
    expect(api.state.areas.map((a) => a.id)).toContain(areaFixture.id);
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("floor:form.cancel") }));
    await closed();
    expect(screen.getByTestId(`floor-area-${areaFixture.id}`)).toBeOnTheScreen();
  });

  it("an area without booked tables is still deleted (204) and announced", async () => {
    const api = await renderFloor(data);
    await openDelete("area", counterAreaFixture.id);
    await confirmDelete("area");
    await closed();
    expect(api.requestsTo("DELETE", `/areas/${counterAreaFixture.id}`)).toHaveLength(1);
    expect(screen.getByTestId("floor-status")).toHaveTextContent(t("floor:status.deleted"));
  });
});

describe("table never booked (AC 5)", () => {
  it("is deleted (204), the sheet closes and nothing is deactivated", async () => {
    const api = await renderFloor();
    await openDelete("table", tableFixture.id);
    await confirmDelete("table");
    await closed();
    expect(api.requestsTo("DELETE", `/tables/${tableFixture.id}`)).toHaveLength(1);
    expect(api.requestsTo("PATCH", `/tables/${tableFixture.id}`)).toHaveLength(0);
    expect(screen.getByTestId("floor-status")).toHaveTextContent(t("floor:status.deleted"));
  });
});

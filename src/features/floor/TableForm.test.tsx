/**
 * Task 03-06: table create / edit / delete and the shared counter, driven through `FloorScreen`
 * (OWNER). Contract: docs/api-contract/openapi.yaml (CreateTableRequest, PatchTableRequest,
 * `force` query of PATCH /tables/{id}).
 *
 * Contract of `src/features/floor/TableForm.tsx` (internal to the screen; props not dictated):
 *  - Opened in `FormSheet` (testID `form-sheet`): by button `floor:table.add` (create; only
 *    rendered when at least one area exists) or by the table menu `floor:table.menu` -> button
 *    `floor:menu.edit` (edit, prefilled). Titles `floor:table.form.createTitle` / `editTitle`.
 *  - Fields (found inside the sheet): radiogroup `floor:table.form.area` with one radio per area,
 *    named by the area name (first area by sortOrder checked by default); radiogroup
 *    `floor:table.form.kind` with radios `floor:table.kind.TABLE` (default) and
 *    `floor:table.kind.COUNTER`; text inputs labelled `floor:table.form.label` (1-20 chars, not
 *    blank), `floor:table.form.minSeats`, `floor:table.form.maxSeats` (1-200, min <= max), and
 *    `floor:table.form.maxPartySize` (>= 1, optional) rendered ONLY while the kind is COUNTER; a
 *    React Native `Switch` labelled `floor:table.form.active` (default on, toggled with
 *    `valueChange`); buttons `floor:form.save` and `floor:form.cancel`. In edit the area and the
 *    kind cannot be changed (the contract's PATCH has no `areaId` / `kind`): they are not sent.
 *  - Create: `POST /tables` body `{ areaId, label, kind, minSeats, maxSeats, active }` plus
 *    `maxPartySize` for COUNTER when filled (numbers, never strings; no `maxPartySize` key for
 *    kind TABLE even if one was typed before switching back). Edit: `PATCH /tables/{id}` with the
 *    edited fields and `version`, never `areaId`, `kind` or `force` on the first attempt.
 *  - Client validation blocks the request and marks the input `aria-invalid`; min > max marks the
 *    min or the max input.
 *  - `400` `errors[]`: server message as text and `aria-invalid` on the matching field.
 *  - `409 TABLE_HAS_FUTURE_RESERVATIONS` on PATCH: alert `floor-form-error` with
 *    `floor:errors.TABLE_HAS_FUTURE_RESERVATIONS` and a button `floor:table.form.forceApply`;
 *    pressing it repeats the PATCH once with query `force=true` and the same body; the sheet
 *    closes on success. On DELETE the same code is explained (alert `floor-form-error`) with no
 *    forced retry, and the table is kept.
 *  - `409 CONCURRENT_MODIFICATION`: `common:errors.CONCURRENT_MODIFICATION`, tables refetched,
 *    input kept, next save uses the new `version`.
 *  - Delete: menu -> `floor:menu.delete` -> confirmation sheet with `floor:table.delete.confirm`
 *    and `floor:form.cancel`. One request per double press on save, force and confirm.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { nameStarting } from "@/test/names";
import { renderWithSession } from "@/test/renderWithSession";
import {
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

beforeEach(async () => {
  await setWidth(375);
});

async function renderFloor(options: Parameters<typeof mockSetupApi>[0] = {}) {
  const api = mockSetupApi(options);
  const view = await renderWithSession(<FloorScreen />);
  await screen.findByTestId(`floor-table-${tableFixture.id}`);
  return { api, ...view };
}

const sheet = () => screen.getByTestId("form-sheet");
const field = (key: string) => within(sheet()).getByLabelText(t(`floor:table.form.${key}`));
const saveButton = () => within(sheet()).getByRole("button", { name: t("floor:form.save") });
const closed = () => waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());
const radio = (name: string, checked?: boolean) =>
  within(sheet()).getByRole("radio", { name, ...(checked === undefined ? {} : { checked }) });

async function openCreate() {
  await fireEvent.press(screen.getByRole("button", { name: t("floor:table.add") }));
  await screen.findByTestId("form-sheet");
}

async function openMenu(tableId: string, item: "edit" | "delete") {
  const row = screen.getByTestId(`floor-table-${tableId}`);
  await fireEvent.press(
    within(row).getByRole("button", { name: nameStarting(t("floor:table.menu", { name: "" })) }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: nameStarting(t(`floor:menu.${item}`, { name: "" })) }),
  );
  await screen.findByTestId("form-sheet");
}

async function fill(values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    await fireEvent.changeText(field(key), value);
  }
}

function gateOnce() {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { gate, release: () => release() };
}

describe("create table", () => {
  it("is not offered while there is no area", async () => {
    mockSetupApi({ areas: [], tables: [] });
    await renderWithSession(<FloorScreen />);
    await screen.findByText(t("floor:empty.title"));
    expect(screen.queryByRole("button", { name: t("floor:table.add") })).toBeNull();
  });

  it("opens with the first area and the kind Tavolo selected, without counter fields", async () => {
    await renderFloor();
    await openCreate();
    expect(radio(areaFixture.name, true)).toBeOnTheScreen();
    expect(radio(t("floor:table.kind.TABLE"), true)).toBeOnTheScreen();
    expect(within(sheet()).queryByLabelText(t("floor:table.form.maxPartySize"))).toBeNull();
    expect(field("active").props.value).toBe(true);
  });

  it("posts a normal table with numbers, closes and lists it", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fill({ label: "T2", minSeats: "2", maxSeats: "6" });
    await fireEvent.press(saveButton());
    await closed();
    expect(api.requestsTo("POST", "/tables")).toHaveLength(1);
    expect(api.requestsTo("POST", "/tables")[0].body).toEqual({
      areaId: areaFixture.id,
      label: "T2",
      kind: "TABLE",
      minSeats: 2,
      maxSeats: 6,
      active: true,
    });
    const created = api.state.tables.find((x) => x.label === "T2");
    expect(await screen.findByTestId(`floor-table-${created?.id}`)).toHaveTextContent("T2", {
      exact: false,
    });
  });

  it("creates the shared counter: counter fields appear only for kind Bancone", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.press(radio(counterAreaFixture.name));
    await fireEvent.press(radio(t("floor:table.kind.COUNTER")));
    expect(field("maxPartySize")).toBeOnTheScreen();
    await fill({ label: "Omakase 2", minSeats: "1", maxSeats: "10", maxPartySize: "4" });
    await fireEvent.press(saveButton());
    await closed();
    expect(api.requestsTo("POST", "/tables")[0].body).toEqual({
      areaId: counterAreaFixture.id,
      label: "Omakase 2",
      kind: "COUNTER",
      minSeats: 1,
      maxSeats: 10,
      maxPartySize: 4,
      active: true,
    });
    const created = api.state.tables.find((x) => x.label === "Omakase 2");
    expect(created?.shared).toBe(true);
    expect(await screen.findByTestId(`floor-table-${created?.id}`)).toBeOnTheScreen();
  });

  it("omits maxPartySize when it is left empty on a counter", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.press(radio(counterAreaFixture.name));
    await fireEvent.press(radio(t("floor:table.kind.COUNTER")));
    await fill({ label: "B2", minSeats: "1", maxSeats: "8" });
    await fireEvent.press(saveButton());
    await closed();
    const body = api.requestsTo("POST", "/tables")[0].body as Record<string, unknown>;
    expect(body.kind).toBe("COUNTER");
    expect("maxPartySize" in body).toBe(false);
  });

  it("drops the counter field again when switching back to Tavolo", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.press(radio(t("floor:table.kind.COUNTER")));
    await fill({ maxPartySize: "4" });
    await fireEvent.press(radio(t("floor:table.kind.TABLE")));
    expect(within(sheet()).queryByLabelText(t("floor:table.form.maxPartySize"))).toBeNull();
    await fill({ label: "T3", minSeats: "1", maxSeats: "2" });
    await fireEvent.press(saveButton());
    await closed();
    const body = api.requestsTo("POST", "/tables")[0].body as Record<string, unknown>;
    expect(body.kind).toBe("TABLE");
    expect("maxPartySize" in body).toBe(false);
  });

  it("can create an inactive table", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fill({ label: "T4", minSeats: "1", maxSeats: "2" });
    await fireEvent(field("active"), "valueChange", false);
    await fireEvent.press(saveButton());
    await closed();
    expect(api.requestsTo("POST", "/tables")[0].body).toMatchObject({ active: false });
  });

  describe("client validation", () => {
    const valid = { label: "T5", minSeats: "1", maxSeats: "4" };

    it.each([
      ["label empty", { label: "" }, ["label"]],
      ["label blank", { label: "   " }, ["label"]],
      ["label longer than 20", { label: "x".repeat(21) }, ["label"]],
      ["max seats 0", { maxSeats: "0", minSeats: "0" }, ["maxSeats"]],
      ["max seats above 200", { maxSeats: "201" }, ["maxSeats"]],
      ["max seats empty", { maxSeats: "" }, ["maxSeats"]],
      ["min seats 0", { minSeats: "0" }, ["minSeats"]],
    ])("blocks %s", async (_name, change, invalid) => {
      const { api } = await renderFloor();
      await openCreate();
      await fill({ ...valid, ...change });
      await fireEvent.press(saveButton());
      await waitFor(() => expect(field(invalid[0]).props["aria-invalid"]).toBe(true));
      expect(api.requestsTo("POST", "/tables")).toHaveLength(0);
      expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
    });

    it("blocks min seats greater than max seats", async () => {
      const { api } = await renderFloor();
      await openCreate();
      await fill({ label: "T5", minSeats: "5", maxSeats: "3" });
      await fireEvent.press(saveButton());
      await waitFor(() =>
        expect(
          [field("minSeats"), field("maxSeats")].some((el) => el.props["aria-invalid"] === true),
        ).toBe(true),
      );
      expect(api.requestsTo("POST", "/tables")).toHaveLength(0);
    });

    it("accepts the limits: label of 20, max seats of 200, min equal to max", async () => {
      const { api } = await renderFloor();
      await openCreate();
      await fill({ label: "x".repeat(20), minSeats: "200", maxSeats: "200" });
      await fireEvent.press(saveButton());
      await closed();
      expect(api.requestsTo("POST", "/tables")[0].body).toMatchObject({
        label: "x".repeat(20),
        minSeats: 200,
        maxSeats: 200,
      });
    });

    it("blocks a counter party limit below 1", async () => {
      const { api } = await renderFloor();
      await openCreate();
      await fireEvent.press(radio(t("floor:table.kind.COUNTER")));
      await fill({ label: "B3", minSeats: "1", maxSeats: "8", maxPartySize: "0" });
      await fireEvent.press(saveButton());
      await waitFor(() => expect(field("maxPartySize").props["aria-invalid"]).toBe(true));
      expect(api.requestsTo("POST", "/tables")).toHaveLength(0);
    });
  });

  it("puts a 400 field error on the right field only", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.tables, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "maxSeats", message: "Max seats is too high for this area" }],
      }),
    );
    await openCreate();
    await fill({ label: "T6", minSeats: "1", maxSeats: "50" });
    await fireEvent.press(saveButton());
    expect(
      await within(sheet()).findByText("Max seats is too high for this area"),
    ).toBeOnTheScreen();
    expect(field("maxSeats").props["aria-invalid"]).toBe(true);
    expect(field("label").props["aria-invalid"]).not.toBe(true);
    expect(field("minSeats").props["aria-invalid"]).not.toBe(true);
    expect(field("maxSeats").props.value).toBe("50");
  });

  it("puts a 400 on the label (duplicate) on the label field", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.tables, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "label", message: "Label already used" }],
      }),
    );
    await openCreate();
    await fill({ label: "T1", minSeats: "1", maxSeats: "4" });
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByText("Label already used")).toBeOnTheScreen();
    expect(field("label").props["aria-invalid"]).toBe(true);
  });

  it("shows a form-level alert for a 400 on an unknown field", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.tables, () =>
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "sortOrder", message: "Bad order" }] }),
    );
    await openCreate();
    await fill({ label: "T6", minSeats: "1", maxSeats: "4" });
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByTestId("floor-form-error")).toBeOnTheScreen();
  });

  it("sends one request when save is pressed twice and when Enter is repeated", async () => {
    const { api } = await renderFloor();
    const { gate, release } = gateOnce();
    intercept("post", SETUP_URLS.tables, async () => {
      await gate;
      return undefined;
    });
    await openCreate();
    await fill({ label: "T8", minSeats: "1", maxSeats: "4" });
    await fireEvent.press(saveButton());
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.press(saveButton());
    await fireEvent(field("label"), "submitEditing");
    await fireEvent(field("label"), "submitEditing");
    release();
    await closed();
    expect(api.requestsTo("POST", "/tables")).toHaveLength(1);
  });
});

describe("edit table", () => {
  it("prefills a normal table, with no counter field", async () => {
    await renderFloor();
    await openMenu(tableFixture.id, "edit");
    expect(field("label").props.value).toBe("T1");
    expect(field("minSeats").props.value).toBe("2");
    expect(field("maxSeats").props.value).toBe("4");
    expect(field("active").props.value).toBe(true);
    expect(within(sheet()).queryByLabelText(t("floor:table.form.maxPartySize"))).toBeNull();
  });

  it("prefills a counter with its party limit", async () => {
    await renderFloor({ tables: [tableFixture, { ...counterTableFixture, maxPartySize: 4 }] });
    await openMenu(counterTableFixture.id, "edit");
    expect(field("maxPartySize").props.value).toBe("4");
    expect(field("maxSeats").props.value).toBe("8");
  });

  it("patches the version and the edited fields, never area, kind or force", async () => {
    const { api } = await renderFloor();
    await openMenu(tableFixture.id, "edit");
    await fill({ label: "T1b", maxSeats: "6" });
    await fireEvent.press(saveButton());
    await closed();
    const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(patches).toHaveLength(1);
    expect(patches[0].body).toMatchObject({
      label: "T1b",
      maxSeats: 6,
      version: tableFixture.version,
    });
    const body = patches[0].body as Record<string, unknown>;
    expect("areaId" in body).toBe(false);
    expect("kind" in body).toBe(false);
    expect(patches[0].query.force).toBeUndefined();
    await waitFor(() =>
      expect(screen.getByTestId(`floor-table-${tableFixture.id}`)).toHaveTextContent("T1b", {
        exact: false,
      }),
    );
  });

  it("deactivates a table", async () => {
    const { api } = await renderFloor();
    await openMenu(tableFixture.id, "edit");
    await fireEvent(field("active"), "valueChange", false);
    await fireEvent.press(saveButton());
    await closed();
    expect(api.requestsTo("PATCH", `/tables/${tableFixture.id}`)[0].body).toMatchObject({
      active: false,
      version: tableFixture.version,
    });
    await waitFor(() =>
      expect(screen.getByTestId(`floor-table-${tableFixture.id}`)).toHaveTextContent(
        t("floor:table.inactive"),
        { exact: false },
      ),
    );
  });

  it("blocks min greater than max when editing", async () => {
    const { api } = await renderFloor();
    await openMenu(tableFixture.id, "edit");
    await fill({ minSeats: "9" });
    await fireEvent.press(saveButton());
    await waitFor(() =>
      expect(
        [field("minSeats"), field("maxSeats")].some((el) => el.props["aria-invalid"] === true),
      ).toBe(true),
    );
    expect(api.requestsTo("PATCH", `/tables/${tableFixture.id}`)).toHaveLength(0);
  });

  describe("409 TABLE_HAS_FUTURE_RESERVATIONS", () => {
    const withoutForce = (request: Request) =>
      new URL(request.url).searchParams.get("force") === null;

    function rejectUnforced() {
      return intercept(
        "patch",
        `${SETUP_URLS.tables}/:id`,
        ({ request }) =>
          withoutForce(request) ? problem(409, "TABLE_HAS_FUTURE_RESERVATIONS") : undefined,
        { record: true },
      );
    }

    it("explains and retries once with force=true and the same data", async () => {
      const { api } = await renderFloor();
      const calls = rejectUnforced();
      await openMenu(tableFixture.id, "edit");
      await fireEvent(field("active"), "valueChange", false);
      await fireEvent.press(saveButton());

      const alert = await within(sheet()).findByTestId("floor-form-error");
      expect(alert).toHaveTextContent(t("floor:errors.TABLE_HAS_FUTURE_RESERVATIONS"), {
        exact: false,
      });
      expect(api.requestsTo("PATCH", `/tables/${tableFixture.id}`)).toHaveLength(1);
      expect(calls.n).toBe(1);

      await fireEvent.press(
        within(sheet()).getByRole("button", { name: t("floor:table.form.forceApply") }),
      );
      await closed();
      const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
      // The refused attempt (no force) and exactly one forced retry with the same data.
      expect(patches).toHaveLength(2);
      expect(patches[0].query.force).toBeUndefined();
      expect(patches[1].query).toEqual({ force: "true" });
      expect(patches[1].body).toEqual(patches[0].body);
      expect(patches[1].body).toMatchObject({ active: false, version: tableFixture.version });
      expect(calls.n).toBe(2);
    });

    it("does not offer the forced retry before the refusal", async () => {
      await renderFloor();
      await openMenu(tableFixture.id, "edit");
      expect(
        within(sheet()).queryByRole("button", { name: t("floor:table.form.forceApply") }),
      ).toBeNull();
    });

    it("sends force=true once when the retry is pressed twice", async () => {
      const { api } = await renderFloor();
      rejectUnforced();
      const { gate, release } = gateOnce();
      intercept("patch", `${SETUP_URLS.tables}/:id`, async ({ request }) => {
        if (!withoutForce(request)) await gate;
        return undefined;
      });
      await openMenu(tableFixture.id, "edit");
      await fireEvent(field("active"), "valueChange", false);
      await fireEvent.press(saveButton());
      const force = () =>
        within(sheet()).getByRole("button", { name: t("floor:table.form.forceApply") });
      await within(sheet()).findByTestId("floor-form-error");
      await fireEvent.press(force());
      await waitFor(() => expect(isDisabled(force())).toBe(true));
      await fireEvent.press(force());
      release();
      await closed();
      const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
      expect(patches.filter((r) => r.query.force === "true")).toHaveLength(1);
      expect(patches).toHaveLength(2);
    });

    it("a normal save after reopening is not forced", async () => {
      const { api } = await renderFloor();
      rejectUnforced();
      await openMenu(tableFixture.id, "edit");
      await fireEvent(field("active"), "valueChange", false);
      await fireEvent.press(saveButton());
      await within(sheet()).findByTestId("floor-form-error");
      await fireEvent.press(within(sheet()).getByRole("button", { name: t("common:sheet.close") }));
      await closed();
      await openMenu(tableFixture.id, "edit");
      await fireEvent.press(saveButton());
      await waitFor(() =>
        expect(within(sheet()).getByTestId("floor-form-error")).toHaveTextContent(
          t("floor:errors.TABLE_HAS_FUTURE_RESERVATIONS"),
          { exact: false },
        ),
      );
      const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
      expect(patches).toHaveLength(2);
      expect(patches.every((r) => r.query.force === undefined)).toBe(true);
    });
  });

  it("409 CONCURRENT_MODIFICATION: message, refetch, input kept, next save uses the new version", async () => {
    const { api } = await renderFloor();
    intercept(
      "patch",
      `${SETUP_URLS.tables}/:id`,
      ({ n }) => {
        if (n !== 1) return undefined;
        api.state.tables[0] = { ...api.state.tables[0], version: 2 };
        return problem(409, "CONCURRENT_MODIFICATION");
      },
      { record: true },
    );
    await openMenu(tableFixture.id, "edit");
    await fill({ label: "T1c" });
    const getsBefore = api.requestsTo("GET", "/tables").length;
    await fireEvent.press(saveButton());
    const alert = await within(sheet()).findByTestId("floor-form-error");
    expect(alert).toHaveTextContent(t("common:errors.CONCURRENT_MODIFICATION"), { exact: false });
    await waitFor(() =>
      expect(api.requestsTo("GET", "/tables").length).toBeGreaterThan(getsBefore),
    );
    expect(field("label").props.value).toBe("T1c");
    expect(
      within(sheet()).queryByRole("button", { name: t("floor:table.form.forceApply") }),
    ).toBeNull();

    await fireEvent.press(saveButton());
    await closed();
    const patches = api.requestsTo("PATCH", `/tables/${tableFixture.id}`);
    expect(patches[0].body).toMatchObject({ label: "T1c", version: 1 });
    expect(patches[1].body).toMatchObject({ label: "T1c", version: 2 });
  });

  it("puts a 400 field error on the label", async () => {
    await renderFloor();
    intercept("patch", `${SETUP_URLS.tables}/:id`, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "label", message: "Label already used" }],
      }),
    );
    await openMenu(tableFixture.id, "edit");
    await fill({ label: "T2" });
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByText("Label already used")).toBeOnTheScreen();
    expect(field("label").props["aria-invalid"]).toBe(true);
  });

  it("404: closes the sheet, refetches and says the table no longer exists", async () => {
    const { api } = await renderFloor();
    intercept("patch", `${SETUP_URLS.tables}/:id`, () => {
      api.state.tables.splice(0, 1);
      return problem(404, "NOT_FOUND");
    });
    await openMenu(tableFixture.id, "edit");
    await fill({ label: "T9" });
    await fireEvent.press(saveButton());
    await closed();
    expect(await screen.findByText(t("common:errors.NOT_FOUND"))).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId(`floor-table-${tableFixture.id}`)).toBeNull());
  });
});

describe("delete table", () => {
  it("asks for confirmation and sends nothing before it", async () => {
    const { api } = await renderFloor();
    await openMenu(tableFixture.id, "delete");
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("floor:form.cancel") }));
    await closed();
    expect(api.requestsTo("DELETE", `/tables/${tableFixture.id}`)).toHaveLength(0);
    expect(screen.getByTestId(`floor-table-${tableFixture.id}`)).toBeOnTheScreen();
  });

  it("deletes after the confirmation and removes the row", async () => {
    const { api } = await renderFloor();
    await openMenu(tableFixture.id, "delete");
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("floor:table.delete.confirm") }),
    );
    await closed();
    expect(api.requestsTo("DELETE", `/tables/${tableFixture.id}`)).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId(`floor-table-${tableFixture.id}`)).toBeNull());
  });

  it("explains 409 TABLE_HAS_FUTURE_RESERVATIONS, offers no force and keeps the table", async () => {
    const { api } = await renderFloor();
    intercept("delete", `${SETUP_URLS.tables}/:id`, () =>
      problem(409, "TABLE_HAS_FUTURE_RESERVATIONS"),
    );
    await openMenu(tableFixture.id, "delete");
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("floor:table.delete.confirm") }),
    );
    const alert = await screen.findByTestId("floor-form-error");
    expect(alert).toHaveTextContent(t("floor:errors.TABLE_HAS_FUTURE_RESERVATIONS"), {
      exact: false,
    });
    expect(screen.queryByRole("button", { name: t("floor:table.form.forceApply") })).toBeNull();
    expect(screen.getByTestId(`floor-table-${tableFixture.id}`)).toBeOnTheScreen();
    expect(api.state.tables.map((x) => x.id)).toContain(tableFixture.id);
  });

  it("sends one request when the confirmation is pressed twice", async () => {
    const { api } = await renderFloor();
    const { gate, release } = gateOnce();
    intercept("delete", `${SETUP_URLS.tables}/:id`, async () => {
      await gate;
      return undefined;
    });
    await openMenu(tableFixture.id, "delete");
    const confirm = () =>
      within(sheet()).getByRole("button", { name: t("floor:table.delete.confirm") });
    await fireEvent.press(confirm());
    await waitFor(() => expect(isDisabled(confirm())).toBe(true));
    await fireEvent.press(confirm());
    release();
    await closed();
    expect(api.requestsTo("DELETE", `/tables/${tableFixture.id}`)).toHaveLength(1);
  });
});

const globals = globalThis as unknown as Record<string, unknown>;

// ---- Task 04-09: Esc typed in a text field (web) -------------------------------------------
// react-native-web's TextInput stops `keydown` from bubbling to `document`, so only a
// capture-phase listener (or a handler on the panel) sees Esc typed in a field. The fake
// `document` below records the phase of every keydown listener so the test can deliver the event
// the way the browser does: to the capture listeners only, then to the panel through React.
// (Same helper in the other 04-09 test files: candidate for src/test/ once that is free.)
function installWebDocument() {
  jest.replaceProperty(Platform, "OS", "web");
  const keydown = new Map<unknown, boolean>();
  const { addEventListener, removeEventListener } = EventTarget.prototype;
  const target = Object.assign(new EventTarget(), { activeElement: { focus: jest.fn() } });
  const doc = Object.assign(target, {
    addEventListener(type: string, fn: EventListener, options?: boolean | AddEventListenerOptions) {
      const capture = options === true || (typeof options === "object" && options.capture === true);
      if (type === "keydown") keydown.set(fn, capture);
      addEventListener.call(target, type, fn, options);
    },
    removeEventListener(type: string, fn: EventListener, options?: boolean | EventListenerOptions) {
      if (type === "keydown") keydown.delete(fn);
      removeEventListener.call(target, type, fn, options);
    },
  });
  globals.document = doc;
  globals.window = doc;
  return {
    doc,
    escapeInField: (input: Parameters<typeof fireEvent>[0]) =>
      act(async () => {
        const event = Object.assign(new Event("keydown"), { key: "Escape" });
        keydown.forEach((capture, fn) => capture && (fn as EventListener)(event));
        await fireEvent(input, "keyDown", { nativeEvent: { key: "Escape" }, key: "Escape" });
      }),
  };
}

describe("TableForm Esc typed in a text field (web, task 04-09)", () => {
  let web: ReturnType<typeof installWebDocument>;

  beforeEach(() => {
    web = installWebDocument();
  });
  afterEach(async () => {
    // The session provider cleans up on `document`: unmount before it goes away.
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  it("closes the sheet without saving", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.changeText(field("label"), "T9");
    await web.escapeInField(field("label"));
    await closed();
    await settle(20);
    expect(api.requestsTo("POST", "/tables")).toHaveLength(0);
  });

  it("another key typed in the field keeps the sheet open", async () => {
    await renderFloor();
    await openCreate();
    await act(async () => {
      await fireEvent(field("label"), "keyDown", { nativeEvent: { key: "a" }, key: "a" });
    });
    expect(sheet()).toBeOnTheScreen();
  });
});

/**
 * Task 03-06: area create / edit / delete, driven through `FloorScreen` (OWNER).
 *
 * Contract of `src/features/floor/AreaForm.tsx` (internal to the screen; props not dictated):
 *  - Opened in `FormSheet` (testID `form-sheet`): by button `floor:area.add` (create) or by the
 *    area menu `floor:area.menu` -> button `floor:menu.edit` (edit, fields prefilled). Sheet title
 *    `floor:area.form.createTitle` / `editTitle`.
 *  - Fields (found inside the sheet): text input labelled `floor:area.form.name` (max 60, not
 *    blank); radiogroup `floor:area.form.kind` with radios `floor:area.kind.INDOOR|OUTDOOR|
 *    COUNTER` (default INDOOR); a React Native `Switch` labelled `floor:area.form.bookableOnline`
 *    (default on; toggled with `valueChange`); buttons `floor:form.save` and `floor:form.cancel`.
 *  - Create: `POST /areas` body `{ name, kind, bookableOnline }`. Edit: `PATCH /areas/{id}` with
 *    `version` read with the list plus the edited fields. The sheet closes on success and the
 *    list shows the saved data.
 *  - Client validation (name required / not blank / <= 60): no request, name input `aria-invalid`.
 *  - Delete: menu -> `floor:menu.delete` opens a confirmation `FormSheet` with button
 *    `floor:area.delete.confirm` and `floor:form.cancel`; nothing is sent before the confirm.
 *  - Errors (alert `testID="floor-form-error"` for form-level ones, sheet stays open, input
 *    kept): `400 VALIDATION_ERROR` `errors[]` on `name` -> server message as text, name input
 *    `aria-invalid` (unknown field -> form-level alert); `409 CONCURRENT_MODIFICATION` ->
 *    `common:errors.CONCURRENT_MODIFICATION` + refetch, next save uses the new `version`;
 *    `409 AREA_IN_USE` on delete -> `floor:errors.AREA_IN_USE`, area kept; `404` ->
 *    sheet closes, list refetched, `common:errors.NOT_FOUND` shown; other failure ->
 *    `common:errors.generic`; network error -> `common:state.offline` banner, sheet stays.
 *  - One request per double press: save and confirm are disabled while pending and a repeated
 *    Enter (`submitEditing`) in the same state sends nothing more.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";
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
  intercept,
  mockSetupApi,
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
  await screen.findByTestId(`floor-area-${areaFixture.id}`);
  return { api, ...view };
}

const sheet = () => screen.getByTestId("form-sheet");
const nameInput = () => within(sheet()).getByLabelText(t("floor:area.form.name"));
const saveButton = () => within(sheet()).getByRole("button", { name: t("floor:form.save") });

async function openCreate() {
  await fireEvent.press(screen.getByRole("button", { name: t("floor:area.add") }));
  await screen.findByTestId("form-sheet");
}

async function openMenu(areaId: string, item: "edit" | "delete") {
  const row = screen.getByTestId(`floor-area-${areaId}`);
  await fireEvent.press(
    within(row).getByRole("button", { name: nameStarting(t("floor:area.menu", { name: "" })) }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: nameStarting(t(`floor:menu.${item}`, { name: "" })) }),
  );
  await screen.findByTestId("form-sheet");
}

const closed = () => waitFor(() => expect(screen.queryByTestId("form-sheet")).toBeNull());

describe("create area", () => {
  it("opens an empty sheet with sensible defaults", async () => {
    await renderFloor();
    await openCreate();
    expect(nameInput().props.value ?? "").toBe("");
    expect(
      within(sheet()).getByRole("radio", { name: t("floor:area.kind.INDOOR"), checked: true }),
    ).toBeOnTheScreen();
    expect(within(sheet()).getByLabelText(t("floor:area.form.bookableOnline")).props.value).toBe(
      true,
    );
  });

  it("posts the data, closes the sheet and lists the new area", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(
      within(sheet()).getByRole("radio", { name: t("floor:area.kind.OUTDOOR") }),
    );
    await fireEvent(
      within(sheet()).getByLabelText(t("floor:area.form.bookableOnline")),
      "valueChange",
      false,
    );
    await fireEvent.press(saveButton());
    await closed();
    expect(api.requestsTo("POST", "/areas")).toHaveLength(1);
    expect(api.requestsTo("POST", "/areas")[0].body).toEqual({
      name: "Terrazza",
      kind: "OUTDOOR",
      bookableOnline: false,
    });
    const created = api.state.areas.find((a) => a.name === "Terrazza");
    expect(created).toBeDefined();
    expect(await screen.findByTestId(`floor-area-${created?.id}`)).toHaveTextContent("Terrazza", {
      exact: false,
    });
  });

  it.each([
    ["empty", ""],
    ["blank", "   "],
    ["longer than 60", "x".repeat(61)],
  ])("blocks a name that is %s on the client", async (_label, value) => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.changeText(nameInput(), value);
    await fireEvent.press(saveButton());
    await waitFor(() => expect(nameInput().props["aria-invalid"]).toBe(true));
    expect(api.requestsTo("POST", "/areas")).toHaveLength(0);
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
  });

  it("accepts a name of exactly 60 characters", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.changeText(nameInput(), "x".repeat(60));
    await fireEvent.press(saveButton());
    await closed();
    expect(api.requestsTo("POST", "/areas")).toHaveLength(1);
  });

  it("puts a 400 field error on the name, keeping the input", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.areas, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "name", message: "Name is not allowed" }],
      }),
    );
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByText("Name is not allowed")).toBeOnTheScreen();
    expect(nameInput().props["aria-invalid"]).toBe(true);
    expect(nameInput().props.value).toBe("Terrazza");
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
  });

  it("shows a form-level alert for a 400 on an unknown field", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.areas, () =>
      problem(400, "VALIDATION_ERROR", { errors: [{ field: "sortOrder", message: "Bad order" }] }),
    );
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByTestId("floor-form-error")).toBeOnTheScreen();
    expect(nameInput().props["aria-invalid"]).not.toBe(true);
  });

  it("shows a generic alert on a 500 and keeps the sheet and the input", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.areas, () => problem(500, "INTERNAL_ERROR"));
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(saveButton());
    const alert = await within(sheet()).findByTestId("floor-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(nameInput().props.value).toBe("Terrazza");
    expect(isDisabled(saveButton())).toBe(false);
  });

  it("shows the offline banner on a network error and keeps the sheet", async () => {
    await renderFloor();
    intercept("post", SETUP_URLS.areas, () => HttpResponse.error());
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(saveButton());
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
    expect(nameInput().props.value).toBe("Terrazza");
  });

  it("sends one request when save is pressed twice and when Enter is repeated", async () => {
    const { api } = await renderFloor();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("post", SETUP_URLS.areas, async () => {
      await gate;
      return undefined;
    });
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(saveButton());
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.press(saveButton());
    await fireEvent(nameInput(), "submitEditing");
    await fireEvent(nameInput(), "submitEditing");
    release();
    await closed();
    expect(api.requestsTo("POST", "/areas")).toHaveLength(1);
  });

  it("closes without a request from the close button", async () => {
    const { api } = await renderFloor();
    await openCreate();
    await fireEvent.changeText(nameInput(), "Terrazza");
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("common:sheet.close") }));
    await closed();
    expect(api.requestsTo("POST", "/areas")).toHaveLength(0);
  });
});

describe("edit area", () => {
  it("prefills the sheet and patches with the version", async () => {
    const { api } = await renderFloor();
    await openMenu(areaFixture.id, "edit");
    expect(nameInput().props.value).toBe(areaFixture.name);
    expect(
      within(sheet()).getByRole("radio", { name: t("floor:area.kind.INDOOR"), checked: true }),
    ).toBeOnTheScreen();
    await fireEvent.changeText(nameInput(), "Sala grande");
    await fireEvent.press(
      within(sheet()).getByRole("radio", { name: t("floor:area.kind.OUTDOOR") }),
    );
    await fireEvent(
      within(sheet()).getByLabelText(t("floor:area.form.bookableOnline")),
      "valueChange",
      false,
    );
    await fireEvent.press(saveButton());
    await closed();
    const [patch] = api.requestsTo("PATCH", `/areas/${areaFixture.id}`);
    expect(api.requestsTo("PATCH", `/areas/${areaFixture.id}`)).toHaveLength(1);
    expect(patch.body).toMatchObject({
      name: "Sala grande",
      kind: "OUTDOOR",
      bookableOnline: false,
      version: areaFixture.version,
    });
    expect(patch.query.force).toBeUndefined();
    await waitFor(() =>
      expect(screen.getByTestId(`floor-area-${areaFixture.id}`)).toHaveTextContent("Sala grande", {
        exact: false,
      }),
    );
  });

  it("puts a 400 field error on the name", async () => {
    await renderFloor();
    intercept("patch", `${SETUP_URLS.areas}/:id`, () =>
      problem(400, "VALIDATION_ERROR", {
        errors: [{ field: "name", message: "Name must not be blank" }],
      }),
    );
    await openMenu(areaFixture.id, "edit");
    await fireEvent.changeText(nameInput(), "Altro");
    await fireEvent.press(saveButton());
    expect(await within(sheet()).findByText("Name must not be blank")).toBeOnTheScreen();
    expect(nameInput().props["aria-invalid"]).toBe(true);
  });

  it("409 CONCURRENT_MODIFICATION: message, refetch, input kept, next save uses the new version", async () => {
    const { api } = await renderFloor();
    const calls = intercept(
      "patch",
      `${SETUP_URLS.areas}/:id`,
      ({ n }) => {
        if (n !== 1) return undefined;
        // Another device saved in the meantime.
        api.state.areas[0] = { ...api.state.areas[0], version: 2 };
        return problem(409, "CONCURRENT_MODIFICATION");
      },
      { record: true },
    );
    await openMenu(areaFixture.id, "edit");
    await fireEvent.changeText(nameInput(), "Sala nuova");
    const getsBefore = api.requestsTo("GET", "/areas").length;
    await fireEvent.press(saveButton());

    const alert = await within(sheet()).findByTestId("floor-form-error");
    expect(alert).toHaveTextContent(t("common:errors.CONCURRENT_MODIFICATION"), { exact: false });
    await waitFor(() => expect(api.requestsTo("GET", "/areas").length).toBeGreaterThan(getsBefore));
    expect(nameInput().props.value).toBe("Sala nuova");

    await fireEvent.press(saveButton());
    await closed();
    expect(calls.n).toBe(2);
    const patches = api.requestsTo("PATCH", `/areas/${areaFixture.id}`);
    expect(patches[0].body).toMatchObject({ name: "Sala nuova", version: 1 });
    expect(patches[1].body).toMatchObject({ name: "Sala nuova", version: 2 });
  });

  it("404: closes the sheet, refetches the list and says the area no longer exists", async () => {
    const { api } = await renderFloor();
    intercept("patch", `${SETUP_URLS.areas}/:id`, () => {
      api.state.areas.splice(0, 1);
      return problem(404, "NOT_FOUND");
    });
    await openMenu(areaFixture.id, "edit");
    await fireEvent.changeText(nameInput(), "Altro");
    await fireEvent.press(saveButton());
    await closed();
    expect(await screen.findByText(t("common:errors.NOT_FOUND"))).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId(`floor-area-${areaFixture.id}`)).toBeNull());
  });

  it("sends one request when save is pressed twice", async () => {
    const { api } = await renderFloor();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("patch", `${SETUP_URLS.areas}/:id`, async () => {
      await gate;
      return undefined;
    });
    await openMenu(areaFixture.id, "edit");
    await fireEvent.changeText(nameInput(), "Altro");
    await fireEvent.press(saveButton());
    await waitFor(() => expect(isDisabled(saveButton())).toBe(true));
    await fireEvent.press(saveButton());
    await fireEvent(nameInput(), "submitEditing");
    release();
    await closed();
    expect(api.requestsTo("PATCH", `/areas/${areaFixture.id}`)).toHaveLength(1);
  });
});

describe("delete area", () => {
  it("asks for confirmation and sends nothing before it", async () => {
    const { api } = await renderFloor();
    await openMenu(areaFixture.id, "delete");
    expect(
      within(sheet()).getByRole("button", { name: t("floor:area.delete.confirm") }),
    ).toBeOnTheScreen();
    await fireEvent.press(within(sheet()).getByRole("button", { name: t("floor:form.cancel") }));
    await closed();
    expect(api.requestsTo("DELETE", `/areas/${areaFixture.id}`)).toHaveLength(0);
    expect(screen.getByTestId(`floor-area-${areaFixture.id}`)).toBeOnTheScreen();
  });

  it("deletes after the confirmation, closes and refreshes areas and tables", async () => {
    const { api } = await renderFloor({ areas: [areaFixture, counterAreaFixture], tables: [] });
    const tablesBefore = api.requestsTo("GET", "/tables").length;
    await openMenu(counterAreaFixture.id, "delete");
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("floor:area.delete.confirm") }),
    );
    await closed();
    expect(api.requestsTo("DELETE", `/areas/${counterAreaFixture.id}`)).toHaveLength(1);
    await waitFor(() =>
      expect(screen.queryByTestId(`floor-area-${counterAreaFixture.id}`)).toBeNull(),
    );
    expect(screen.getByTestId(`floor-area-${areaFixture.id}`)).toBeOnTheScreen();
    await waitFor(() =>
      expect(api.requestsTo("GET", "/tables").length).toBeGreaterThan(tablesBefore),
    );
  });

  it("explains 409 AREA_IN_USE and keeps the area", async () => {
    const { api } = await renderFloor();
    intercept("delete", `${SETUP_URLS.areas}/:id`, () => problem(409, "AREA_IN_USE"));
    await openMenu(areaFixture.id, "delete");
    await fireEvent.press(
      within(sheet()).getByRole("button", { name: t("floor:area.delete.confirm") }),
    );
    const alert = await screen.findByTestId("floor-form-error");
    expect(alert).toHaveTextContent(t("floor:errors.AREA_IN_USE"), { exact: false });
    expect(screen.getByTestId(`floor-area-${areaFixture.id}`)).toBeOnTheScreen();
    expect(api.state.areas.map((a) => a.id)).toContain(areaFixture.id);
  });

  it("sends one request when the confirmation is pressed twice", async () => {
    const { api } = await renderFloor();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("delete", `${SETUP_URLS.areas}/:id`, async () => {
      await gate;
      return undefined;
    });
    await openMenu(areaFixture.id, "delete");
    const confirm = () =>
      within(sheet()).getByRole("button", { name: t("floor:area.delete.confirm") });
    await fireEvent.press(confirm());
    await waitFor(() => expect(isDisabled(confirm())).toBe(true));
    await fireEvent.press(confirm());
    release();
    await closed();
    expect(api.requestsTo("DELETE", `/areas/${areaFixture.id}`)).toHaveLength(1);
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

describe("AreaForm Esc typed in a text field (web, task 04-09)", () => {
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
    await fireEvent.changeText(nameInput(), "Terrazza");
    await web.escapeInField(nameInput());
    await closed();
    await settle(20);
    expect(api.requestsTo("POST", "/areas")).toHaveLength(0);
  });

  it("another key typed in the field keeps the sheet open", async () => {
    await renderFloor();
    await openCreate();
    await act(async () => {
      await fireEvent(nameInput(), "keyDown", { nativeEvent: { key: "a" }, key: "a" });
    });
    expect(sheet()).toBeOnTheScreen();
  });
});

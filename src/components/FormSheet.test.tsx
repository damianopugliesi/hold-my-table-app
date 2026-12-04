/**
 * Task 03-03: FormSheet (docs/tasks/03-setup-03-shared-setup-ui.md, chapter Shared conventions).
 *
 * Assumed API of './FormSheet' (named export `FormSheet`):
 *
 *   <FormSheet title="..." onClose={fn} actions={<node/>}>{children}</FormSheet>
 *
 * - Mounted only while open: the parent renders it conditionally, there is no `visible` prop.
 * - Root testID `form-sheet` (one at a time). Inside it, the presentation container has testID
 *   `form-sheet-bottom` below 1024 px (bottom sheet) and `form-sheet-dialog` from 1024 px
 *   (centred dialog); exactly one of the two exists.
 * - The scrim has testID `form-sheet-scrim`; pressing it calls `onClose`.
 * - The close button is a button named `i18n.t('sheet.close')` (common namespace, IT and EN).
 * - `actions` is rendered in the sticky actions area, inside the sheet.
 * - Web: the sheet has `role="dialog"` with `aria-modal` and its accessible name is the title
 *   (set `aria-label` / `accessibilityLabel` to the title, or make the title the whole name).
 *   Esc calls `onClose`: the test fires `keyDown` with `key: 'Escape'` on the sheet and also
 *   dispatches a `keydown` on `document`, so a handler on either is enough (it may fire once or
 *   twice, the test only requires at least one call).
 * - Web: on open the focused element (`document.activeElement`) is remembered as the opener and
 *   `.focus()` is called on it when the sheet unmounts.
 */
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Platform, Text, TextInput } from "react-native";

import { i18n } from "@/i18n";
import { renderWithTheme } from "@/test/renderWithTheme";
import { setWidth } from "@/test/viewport";

import { FormSheet } from "./FormSheet";

const TITLE = "Test sheet title";
const globals = globalThis as unknown as Record<string, unknown>;

afterEach(() => jest.restoreAllMocks());

async function renderSheet(onClose = jest.fn()) {
  const view = await renderWithTheme(
    <FormSheet
      title={TITLE}
      onClose={onClose}
      actions={<Text testID="sheet-actions">actions</Text>}
    >
      <Text testID="sheet-content">content</Text>
    </FormSheet>,
  );
  return { ...view, onClose };
}

describe("FormSheet layout", () => {
  it("renders as a bottom sheet at 375 px", async () => {
    await setWidth(375);
    await renderSheet();
    const root = screen.getByTestId("form-sheet");
    expect(within(root).getByTestId("form-sheet-bottom")).toBeOnTheScreen();
    expect(screen.queryByTestId("form-sheet-dialog")).toBeNull();
  });

  it("renders as a centred dialog at 1280 px", async () => {
    await setWidth(1280);
    await renderSheet();
    const root = screen.getByTestId("form-sheet");
    expect(within(root).getByTestId("form-sheet-dialog")).toBeOnTheScreen();
    expect(screen.queryByTestId("form-sheet-bottom")).toBeNull();
  });

  it.each([
    [1023, "form-sheet-bottom"],
    [1024, "form-sheet-dialog"],
  ])("switches at the 1024 px breakpoint (%i px)", async (width, id) => {
    await setWidth(width);
    await renderSheet();
    expect(screen.getByTestId(id)).toBeOnTheScreen();
  });

  it("shows the title, the content and the actions inside the sheet", async () => {
    await setWidth(375);
    await renderSheet();
    const root = screen.getByTestId("form-sheet");
    expect(within(root).getByText(TITLE)).toBeOnTheScreen();
    expect(within(root).getByTestId("sheet-content")).toBeOnTheScreen();
    expect(within(root).getByTestId("sheet-actions")).toBeOnTheScreen();
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await setWidth(375);
    await renderWithTheme(
      <FormSheet title={TITLE} onClose={jest.fn()}>
        <Text>content</Text>
      </FormSheet>,
      scheme,
    );
    expect(screen.getByTestId("form-sheet")).toBeOnTheScreen();
  });
});

describe("FormSheet closing", () => {
  it("the close button calls onClose once", async () => {
    await setWidth(375);
    const { onClose } = await renderSheet();
    const root = screen.getByTestId("form-sheet");
    const close = within(root).getByRole("button", { name: i18n.t("sheet.close") });
    await fireEvent.press(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("the scrim calls onClose", async () => {
    await setWidth(375);
    const { onClose } = await renderSheet();
    await fireEvent.press(screen.getByTestId("form-sheet-scrim"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("pressing inside the content does not close it", async () => {
    await setWidth(375);
    const { onClose } = await renderSheet();
    await fireEvent.press(screen.getByTestId("sheet-content"));
    expect(onClose).not.toHaveBeenCalled();
  });

  describe("web", () => {
    let doc: EventTarget & { activeElement: { focus: jest.Mock } | null };

    beforeEach(() => {
      jest.replaceProperty(Platform, "OS", "web");
      doc = Object.assign(new EventTarget(), {
        activeElement: { focus: jest.fn() },
      });
      globals.document = doc;
      globals.window = doc;
    });

    afterEach(() => {
      delete globals.document;
      delete globals.window;
    });

    async function pressEscape() {
      await fireEvent(screen.getByTestId("form-sheet"), "keyDown", {
        nativeEvent: { key: "Escape" },
        key: "Escape",
      });
      await act(async () => {
        doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
      });
    }

    it("has the dialog role and the title as its accessible name", async () => {
      await setWidth(1280);
      await renderSheet();
      const dialog = screen.getByRole("dialog", { name: TITLE });
      expect(dialog).toBeOnTheScreen();
      expect(within(dialog).getByTestId("sheet-content")).toBeOnTheScreen();
    });

    // react-native-web's Modal adds its own outer role="dialog" in the browser; Jest renders the
    // react-native Modal mock, so that wrapper is only verifiable in Playwright
    // (e2e/setupSheets.spec.ts). Here: whichever element carries it, exactly one dialog.
    it("exposes exactly one dialog, named with the title", async () => {
      await setWidth(375);
      await renderSheet();
      const dialogs = screen.queryAllByRole("dialog", { includeHiddenElements: true });
      expect(dialogs).toHaveLength(1);
      expect(screen.getByRole("dialog", { name: TITLE })).toBe(dialogs[0]);
    });

    it("is modal", async () => {
      await setWidth(375);
      await renderSheet();
      const dialog = screen.getByRole("dialog", { name: TITLE });
      const props = dialog.props as Record<string, unknown>;
      expect(props["aria-modal"] === true || props.accessibilityViewIsModal === true).toBe(true);
    });

    it("Esc calls onClose", async () => {
      await setWidth(1280);
      const { onClose } = await renderSheet();
      await pressEscape();
      expect(onClose).toHaveBeenCalled();
    });

    it("one Esc press calls onClose exactly once, as a browser delivers it", async () => {
      await setWidth(1280);
      const { onClose } = await renderSheet();
      // A browser delivers one physical key press both to the React handler (bubbling from the
      // focused element) and to document listeners. Both are simulated here in sequence, since
      // the test environment has no DOM to dispatch one real event.
      await pressEscape();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("a key other than Esc does not close it", async () => {
      await setWidth(1280);
      const { onClose } = await renderSheet();
      await fireEvent(screen.getByTestId("form-sheet"), "keyDown", {
        nativeEvent: { key: "a" },
        key: "a",
      });
      await act(async () => {
        doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "a" }));
      });
      expect(onClose).not.toHaveBeenCalled();
    });

    it("gives the focus back to the opener on close", async () => {
      await setWidth(1280);
      const opener = doc.activeElement as { focus: jest.Mock };
      const { unmount } = await renderSheet();
      expect(opener.focus).not.toHaveBeenCalled();
      // The new focus target after opening must not be mistaken for the opener.
      doc.activeElement = { focus: jest.fn() };
      await unmount();
      expect(opener.focus).toHaveBeenCalled();
    });
  });
});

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

describe("FormSheet Esc typed in a text field (web, task 04-09)", () => {
  let web: ReturnType<typeof installWebDocument>;

  beforeEach(() => {
    web = installWebDocument();
  });
  afterEach(async () => {
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  async function renderWithField(onClose = jest.fn()) {
    await setWidth(1280);
    await renderWithTheme(
      <FormSheet title={TITLE} onClose={onClose}>
        <TextInput accessibilityLabel="Name" />
      </FormSheet>,
    );
    return onClose;
  }

  it("Esc in a focused text field closes the sheet once", async () => {
    const onClose = await renderWithField();
    await web.escapeInField(screen.getByLabelText("Name"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Esc outside a field still closes it once, as before", async () => {
    const onClose = await renderWithField();
    await act(async () => {
      web.doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("another key typed in the field does not close it", async () => {
    const onClose = await renderWithField();
    await act(async () => {
      await fireEvent(screen.getByLabelText("Name"), "keyDown", {
        nativeEvent: { key: "a" },
        key: "a",
      });
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});

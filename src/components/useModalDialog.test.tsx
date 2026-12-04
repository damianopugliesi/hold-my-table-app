/**
 * Task 04-09: `useModalDialog`, the shared Modal dialog behaviour of `FormSheet` and
 * `ReservationDetailScreen` (docs/tasks/04-today-09-review-fixups-modal.md, ADR 007).
 *
 * Contract of `src/components/useModalDialog.ts` (named export `useModalDialog`):
 *
 *   const { modalProps, panelProps } = useModalDialog({ title, onClose });
 *
 *  - `modalProps` is spread on the transparent `<Modal>`: it holds the callback `ref` that tells
 *    the hook whether the Modal is a DOM node (react-native-web) and `onRequestClose`
 *    (`onClose` on native, `undefined` on the web, where Esc is handled by the hook). On the web
 *    it also holds `aria-label` = `title` (the Modal wrapper is then the one named dialog).
 *  - `panelProps` is spread on the panel `<View>`: it holds the `ref` the hook focuses. Web:
 *    `tabIndex: -1`; while the Modal is not a DOM node (Jest's mock) the panel is the dialog
 *    (`role="dialog"`, `aria-modal`, `aria-label` = title), once the Modal ref got a DOM node the
 *    panel carries no role, no `aria-modal` and no name, so there is exactly one named dialog.
 *    Native: `accessibilityLabel` = title and no web props.
 *  - Web only, while mounted: focus moves into the panel on mount, goes back to the element that
 *    was `document.activeElement` when it opened on unmount, and Esc calls the LATEST `onClose`.
 *    Esc must be seen while a text field has focus: react-native-web's `TextInput` stops the
 *    bubbling of `keydown`, so the hook listens in the capture phase of `document` (or on the
 *    panel), never only in the bubbling phase.
 *  - It does not latch: `onClose` may leave the dialog open (a request in flight), a later Esc
 *    calls it again. After unmount Esc does nothing (listener removed).
 *  - Several dialogs: only the topmost open one (the last mounted) reacts to Esc; when it
 *    unmounts the one under it reacts again. No flag is passed between them.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { useEffect } from "react";
import { Modal, Platform, Text, TextInput, View } from "react-native";

import { spyOnFocus } from "@/test/focusSpy";

import { useModalDialog } from "./useModalDialog";

const TITLE = "Dialog under test";
const globals = globalThis as unknown as Record<string, unknown>;

type FakeDocument = EventTarget & { activeElement: { focus: jest.Mock } | null };
let doc: FakeDocument;
// Listeners registered on `document` for keydown, with their phase.
let keydown: Map<unknown, boolean>;

function installWebDocument() {
  jest.replaceProperty(Platform, "OS", "web");
  keydown = new Map();
  const { addEventListener, removeEventListener } = EventTarget.prototype;
  const target = Object.assign(new EventTarget(), { activeElement: { focus: jest.fn() } });
  doc = Object.assign(target, {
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
}

const keydownEvent = (key: string) => Object.assign(new Event("keydown"), { key });
/** An Esc that reaches `document` normally (focus on a button or on the page). */
const pressEscape = (key = "Escape") =>
  act(async () => {
    doc.dispatchEvent(keydownEvent(key));
  });
/** An Esc typed in a focused text field: its keydown never reaches the bubbling listeners. */
const pressEscapeInField = (input: Parameters<typeof fireEvent>[0]) =>
  act(async () => {
    const event = keydownEvent("Escape");
    keydown.forEach((capture, fn) => capture && (fn as EventListener)(event));
    await fireEvent(input, "keyDown", { nativeEvent: { key: "Escape" }, key: "Escape" });
  });

function Probe({
  id,
  title = TITLE,
  onClose,
}: {
  id: string;
  title?: string;
  onClose: () => void;
}) {
  const { modalProps, panelProps } = useModalDialog({ title, onClose });
  return (
    <Modal transparent {...modalProps}>
      <View testID={`panel-${id}`} {...panelProps}>
        <TextInput testID={`field-${id}`} accessibilityLabel={`field ${id}`} />
        <Text>{id}</Text>
      </View>
    </Modal>
  );
}

afterEach(() => jest.restoreAllMocks());

describe("useModalDialog on the web", () => {
  beforeEach(installWebDocument);
  afterEach(async () => {
    await screen.unmount();
    delete globals.document;
    delete globals.window;
  });

  describe("Esc", () => {
    it("calls onClose when Esc reaches the document", async () => {
      const onClose = jest.fn();
      await render(<Probe id="a" onClose={onClose} />);
      await pressEscape();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("ignores any other key", async () => {
      const onClose = jest.fn();
      await render(<Probe id="a" onClose={onClose} />);
      await pressEscape("a");
      await pressEscape("Enter");
      expect(onClose).not.toHaveBeenCalled();
    });

    it("calls onClose once when Esc is typed in a focused text field", async () => {
      const onClose = jest.fn();
      await render(<Probe id="a" onClose={onClose} />);
      await pressEscapeInField(screen.getByTestId("field-a"));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("calls onClose once when the same press also bubbles to the document", async () => {
      const onClose = jest.fn();
      await render(<Probe id="a" onClose={onClose} />);
      // Not swallowed (focus on a button): the document sees the event in both phases, and the
      // panel sees it too.
      await act(async () => {
        doc.dispatchEvent(keydownEvent("Escape"));
        await fireEvent(screen.getByTestId("panel-a"), "keyDown", {
          nativeEvent: { key: "Escape" },
          key: "Escape",
        });
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("calls the latest onClose after a rerender", async () => {
      const first = jest.fn();
      const second = jest.fn();
      const view = await render(<Probe id="a" onClose={first} />);
      await view.rerender(<Probe id="a" onClose={second} />);
      await pressEscape();
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it("does not latch: a dialog that stays open closes on a later Esc", async () => {
      const onClose = jest.fn();
      await render(<Probe id="a" onClose={onClose} />);
      await pressEscape();
      await pressEscape();
      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it("does nothing after the dialog unmounted", async () => {
      const onClose = jest.fn();
      const view = await render(<Probe id="a" onClose={onClose} />);
      await view.rerender(<View />);
      await pressEscape();
      await act(async () => {
        keydown.forEach((_capture, fn) => (fn as EventListener)(keydownEvent("Escape")));
      });
      expect(keydown.size).toBe(0);
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("focus", () => {
    it("moves the focus into the panel on open", async () => {
      const focus = await spyOnFocus();
      await render(<Probe id="a" onClose={jest.fn()} />);
      expect(focus.focused().some((props) => props.testID === "panel-a")).toBe(true);
    });

    it("gives the focus back to the opener on unmount, not before", async () => {
      const opener = doc.activeElement as { focus: jest.Mock };
      const view = await render(<Probe id="a" onClose={jest.fn()} />);
      expect(opener.focus).not.toHaveBeenCalled();
      // The element focused inside the dialog must not be mistaken for the opener.
      doc.activeElement = { focus: jest.fn() };
      await view.rerender(<View />);
      expect(opener.focus).toHaveBeenCalledTimes(1);
    });

    it("does not touch the opener while the dialog stays open after Esc", async () => {
      const opener = doc.activeElement as { focus: jest.Mock };
      await render(<Probe id="a" onClose={jest.fn()} />);
      await pressEscape();
      expect(opener.focus).not.toHaveBeenCalled();
    });
  });

  describe("nested dialogs", () => {
    function Stack({ inner, onOuter, onInner }: Record<string, unknown>) {
      return (
        <>
          <Probe id="outer" onClose={onOuter as () => void} />
          {inner === true ? (
            <Probe id="inner" title="Inner dialog" onClose={onInner as () => void} />
          ) : null}
        </>
      );
    }

    it("one Esc reaches only the inner dialog, the next one the outer", async () => {
      const onOuter = jest.fn();
      const onInner = jest.fn();
      const view = await render(<Stack inner onOuter={onOuter} onInner={onInner} />);
      await pressEscape();
      expect(onInner).toHaveBeenCalledTimes(1);
      expect(onOuter).not.toHaveBeenCalled();

      await view.rerender(<Stack inner={false} onOuter={onOuter} onInner={onInner} />);
      await pressEscape();
      expect(onOuter).toHaveBeenCalledTimes(1);
      expect(onInner).toHaveBeenCalledTimes(1);
    });

    it("the same holds for an Esc typed in the inner dialog's text field", async () => {
      const onOuter = jest.fn();
      const onInner = jest.fn();
      await render(<Stack inner onOuter={onOuter} onInner={onInner} />);
      await pressEscapeInField(screen.getByTestId("field-inner", { includeHiddenElements: true }));
      expect(onInner).toHaveBeenCalledTimes(1);
      expect(onOuter).not.toHaveBeenCalled();
    });

    it("an inner dialog that stays open keeps absorbing Esc", async () => {
      const onOuter = jest.fn();
      const onInner = jest.fn();
      await render(<Stack inner onOuter={onOuter} onInner={onInner} />);
      await pressEscape();
      await pressEscape();
      expect(onInner).toHaveBeenCalledTimes(2);
      expect(onOuter).not.toHaveBeenCalled();
    });
  });

  describe("dialog semantics", () => {
    it("is the one named, modal dialog while the Modal is not a DOM node", async () => {
      await render(<Probe id="a" onClose={jest.fn()} />);
      const dialogs = screen.queryAllByRole("dialog", { includeHiddenElements: true });
      expect(dialogs).toHaveLength(1);
      expect(screen.getByRole("dialog", { name: TITLE })).toBe(dialogs[0]);
      const props = dialogs[0].props as Record<string, unknown>;
      expect(props["aria-modal"] === true || props.accessibilityViewIsModal === true).toBe(true);
    });

    it("leaves the Modal wrapper as the only named dialog once the Modal ref is a DOM node", async () => {
      const captured: { modal?: Record<string, unknown> } = {};
      function InBrowser() {
        const { modalProps, panelProps } = useModalDialog({ title: TITLE, onClose: jest.fn() });
        useEffect(() => {
          captured.modal = modalProps as unknown as Record<string, unknown>;
          // What react-native-web gives the ref: the wrapper DOM node.
          (modalProps.ref as unknown as (node: unknown) => void)({ getAttribute: () => null });
          // eslint-disable-next-line react-hooks/exhaustive-deps
        }, []);
        return (
          <View testID="panel" {...panelProps}>
            <Text>content</Text>
          </View>
        );
      }
      await render(<InBrowser />);
      expect(screen.queryAllByRole("dialog", { includeHiddenElements: true })).toHaveLength(0);
      const panel = screen.getByTestId("panel");
      expect((panel.props as Record<string, unknown>).tabIndex).toBe(-1);
      expect((panel.props as Record<string, unknown>)["aria-label"]).toBeUndefined();
      expect(captured.modal?.["aria-label"]).toBe(TITLE);
    });
  });

  it("passes no onRequestClose to the Modal (Esc is handled by the hook)", async () => {
    const { result } = await renderHook(() => useModalDialog({ title: TITLE, onClose: jest.fn() }));
    expect(result.current.modalProps.onRequestClose).toBeUndefined();
  });
});

describe("useModalDialog on native", () => {
  it("closes through onRequestClose (Android back button) and names the panel", async () => {
    const onClose = jest.fn();
    const { result } = await renderHook(() => useModalDialog({ title: TITLE, onClose }));
    expect(typeof result.current.modalProps.onRequestClose).toBe("function");
    result.current.modalProps.onRequestClose?.({} as never);
    expect(onClose).toHaveBeenCalledTimes(1);
    const panel = result.current.panelProps as Record<string, unknown>;
    expect(panel.accessibilityLabel).toBe(TITLE);
    expect(panel.role).toBeUndefined();
    expect(panel.tabIndex).toBeUndefined();
  });
});

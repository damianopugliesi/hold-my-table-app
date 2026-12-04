import { act, fireEvent } from "@testing-library/react-native";
import { Platform } from "react-native";

const globals = globalThis as unknown as Record<string, unknown>;

/**
 * Fake web `document` for Esc tests (task 04-09).
 *
 * react-native-web's TextInput stops `keydown` from bubbling to `document`, so only a
 * capture-phase listener (or a handler on the panel) sees Esc typed in a field. The fake
 * `document` records the phase of every keydown listener so a test can deliver the event the way
 * the browser does: to the capture listeners only, then to the panel through React.
 *
 * Sets `Platform.OS` to "web" (`jest.replaceProperty`: undo with `jest.restoreAllMocks()`) and
 * installs `document` and `window` on `globalThis`: the caller deletes both after the test.
 */
export function installWebDocument() {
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
    /** Listeners registered on `doc` for keydown, with their phase (true = capture). */
    keydown,
    /** An Esc typed in a focused text field: only the capture listeners and the field see it. */
    escapeInField: (input: Parameters<typeof fireEvent>[0]) =>
      act(async () => {
        const event = Object.assign(new Event("keydown"), { key: "Escape" });
        keydown.forEach((capture, fn) => capture && (fn as EventListener)(event));
        await fireEvent(input, "keyDown", { nativeEvent: { key: "Escape" }, key: "Escape" });
      }),
  };
}

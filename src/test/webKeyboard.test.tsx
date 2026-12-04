import { render, screen } from "@testing-library/react-native";
import { Platform, TextInput } from "react-native";

import { installWebDocument } from "./webKeyboard";

const globals = globalThis as unknown as Record<string, unknown>;

afterEach(() => {
  delete globals.document;
  delete globals.window;
  jest.restoreAllMocks();
});

describe("installWebDocument", () => {
  it("switches to the web platform and installs document and window", () => {
    const web = installWebDocument();
    expect(Platform.OS).toBe("web");
    expect(globals.document).toBe(web.doc);
    expect(globals.window).toBe(web.doc);
  });

  it("records the phase of keydown listeners and forgets removed ones", () => {
    const { doc, keydown } = installWebDocument();
    const bubbling = jest.fn();
    const capturing = jest.fn();
    doc.addEventListener("keydown", bubbling);
    doc.addEventListener("keydown", capturing, true);
    expect(keydown.get(bubbling)).toBe(false);
    expect(keydown.get(capturing)).toBe(true);
    doc.removeEventListener("keydown", capturing, true);
    expect(keydown.has(capturing)).toBe(false);
  });

  it("escapeInField reaches the capture listeners and the field, not the bubbling ones", async () => {
    const { doc, escapeInField } = installWebDocument();
    const bubbling = jest.fn();
    const capturing = jest.fn();
    const onKeyPress = jest.fn();
    doc.addEventListener("keydown", bubbling);
    doc.addEventListener("keydown", capturing, true);
    await render(
      <TextInput accessibilityLabel="field" onKeyPress={onKeyPress} onKeyDown={onKeyPress} />,
    );
    await escapeInField(screen.getByLabelText("field"));
    expect(capturing).toHaveBeenCalledTimes(1);
    expect(onKeyPress).toHaveBeenCalled();
    expect(bubbling).not.toHaveBeenCalled();
  });
});

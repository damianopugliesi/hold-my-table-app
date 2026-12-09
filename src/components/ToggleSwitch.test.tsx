/**
 * Task 05b-09: ToggleSwitch (docs/tasks/05b-fixes-09-ios-switch.md, ACs 1-4).
 *
 * Assumed API of './ToggleSwitch' (named export `ToggleSwitch`):
 *   <ToggleSwitch value onValueChange={(next: boolean) => void} disabled? accessibilityLabel testID />
 *
 * Assumed structure (the task fixes sizes, not test ids; frontend-dev may rename if the report says so):
 *  - ONE element with role `switch` (the pressable), carrying `testID`, name from `accessibilityLabel`,
 *    `accessibilityState` {checked, disabled} and, on the web, `aria-checked` / `aria-disabled`.
 *  - inside it, `${testID}-track` (51 x 31, never stretched) and `${testID}-thumb` (27 x 27).
 *  - the switch element is at least sizes.touchTarget wide and high (style size or hitSlop).
 */
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform, StyleSheet } from "react-native";

import { isDisabled } from "@/test/a11y";
import { renderWithTheme } from "@/test/renderWithTheme";
import { colors, sizes } from "@/theme";

import { ToggleSwitch } from "./ToggleSwitch";

afterEach(() => jest.restoreAllMocks());

async function renderSwitch(
  props: Partial<React.ComponentProps<typeof ToggleSwitch>> = {},
  scheme: "light" | "dark" = "light",
) {
  const onValueChange = jest.fn();
  const view = await renderWithTheme(
    <ToggleSwitch
      value={false}
      onValueChange={onValueChange}
      accessibilityLabel="Switch label"
      testID="toggle"
      {...props}
    />,
    scheme,
  );
  return { ...view, onValueChange };
}

const theSwitch = () => screen.getByRole("switch", { name: "Switch label" });
const flat = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, number | string | undefined>;
const checked = (el: { props: { accessibilityState?: unknown } }) =>
  (el.props.accessibilityState as { checked?: boolean } | undefined)?.checked;

describe("ToggleSwitch", () => {
  it("is exactly one switch named by its label, with the given testID", async () => {
    await renderSwitch();
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(theSwitch()).toBeOnTheScreen();
    expect(theSwitch().props.testID).toBe("toggle");
  });

  it.each([true, false])("reports checked=%s through accessibilityState", async (value) => {
    await renderSwitch({ value });
    expect(checked(theSwitch())).toBe(value);
  });

  it("reports disabled through accessibilityState only when disabled", async () => {
    const view = await renderSwitch();
    expect(isDisabled(theSwitch())).toBe(false);
    await view.rerender(
      <ToggleSwitch
        value={false}
        onValueChange={jest.fn()}
        accessibilityLabel="Switch label"
        testID="toggle"
        disabled
      />,
    );
    expect(isDisabled(theSwitch())).toBe(true);
  });

  it.each([true, false])("a press asks for the opposite value (value=%s)", async (value) => {
    const { onValueChange } = await renderSwitch({ value });
    await fireEvent.press(theSwitch());
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(!value);
  });

  it("is controlled: a press alone does not change the reported state", async () => {
    await renderSwitch({ value: false });
    await fireEvent.press(theSwitch());
    expect(checked(theSwitch())).toBe(false);
  });

  it("disabled: a press does not call onValueChange", async () => {
    const { onValueChange } = await renderSwitch({ value: true, disabled: true });
    await fireEvent.press(theSwitch());
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("has a touch target of at least sizes.touchTarget in both directions", async () => {
    await renderSwitch();
    const style = flat(theSwitch());
    const slop = (theSwitch().props.hitSlop ?? {}) as Record<string, number | undefined>;
    const size = (dim: "width" | "height", a: string, b: string) =>
      Math.max(
        Number(style[dim] ?? 0),
        Number(style[dim === "width" ? "minWidth" : "minHeight"] ?? 0),
      ) +
      (slop[a] ?? 0) +
      (slop[b] ?? 0);
    expect(size("width", "left", "right")).toBeGreaterThanOrEqual(sizes.touchTarget);
    expect(size("height", "top", "bottom")).toBeGreaterThanOrEqual(sizes.touchTarget);
  });

  it("draws a 51 x 31 pill track and a 27 px round thumb, never stretched", async () => {
    await renderSwitch();
    const track = flat(screen.getByTestId("toggle-track"));
    expect(track.width).toBe(51);
    expect(track.height).toBe(31);
    expect(Number(track.borderRadius)).toBeGreaterThanOrEqual(31 / 2);
    const thumb = flat(screen.getByTestId("toggle-thumb"));
    expect(thumb.width).toBe(27);
    expect(thumb.height).toBe(27);
    expect(Number(thumb.borderRadius)).toBeGreaterThanOrEqual(27 / 2);
    // The track must not carry the touch-target size (the 05b-04 web bug).
    expect(Number(track.minWidth ?? 0)).toBeLessThan(sizes.touchTarget);
    expect(Number(track.minHeight ?? 0)).toBeLessThan(sizes.touchTarget);
  });

  it.each(["light", "dark"] as const)("uses theme tokens for the track in %s", async (scheme) => {
    const view = await renderSwitch({ value: true }, scheme);
    expect(flat(screen.getByTestId("toggle-track")).backgroundColor).toBe(colors[scheme].primary);
    await view.rerender(
      <ToggleSwitch
        value={false}
        onValueChange={jest.fn()}
        accessibilityLabel="Switch label"
        testID="toggle"
      />,
    );
    expect(flat(screen.getByTestId("toggle-track")).backgroundColor).toBe(
      scheme === "light" ? colors.light.outline : colors.dark.surfaceContainerHighest,
    );
  });

  it.each(["light", "dark"] as const)(
    "colours the thumb with onPrimary when on and onPrimaryContainer when off in %s",
    async (scheme) => {
      const view = await renderSwitch({ value: true }, scheme);
      expect(flat(screen.getByTestId("toggle-thumb")).backgroundColor).toBe(
        colors[scheme].onPrimary,
      );
      await view.rerender(
        <ToggleSwitch
          value={false}
          onValueChange={jest.fn()}
          accessibilityLabel="Switch label"
          testID="toggle"
        />,
      );
      expect(flat(screen.getByTestId("toggle-thumb")).backgroundColor).toBe(
        colors[scheme].onPrimaryContainer,
      );
      await view.rerender(
        <ToggleSwitch
          value
          onValueChange={jest.fn()}
          accessibilityLabel="Switch label"
          testID="toggle"
        />,
      );
      expect(flat(screen.getByTestId("toggle-thumb")).backgroundColor).toBe(
        colors[scheme].onPrimary,
      );
    },
  );

  it("is dimmed when disabled", async () => {
    await renderSwitch({ disabled: true });
    const dimmed = [theSwitch(), screen.getByTestId("toggle-track")].some(
      (el) => Number(flat(el).opacity ?? 1) < 1,
    );
    expect(dimmed).toBe(true);
  });

  it("has no aria-* props off the web", async () => {
    await renderSwitch({ disabled: true });
    expect(theSwitch().props["aria-checked"]).toBeUndefined();
  });

  describe("web", () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, "OS", "web");
    });

    it.each([true, false])("sets aria-checked=%s", async (value) => {
      await renderSwitch({ value });
      expect(theSwitch().props["aria-checked"]).toBe(value);
      expect(theSwitch().props["aria-disabled"]).toBeFalsy();
    });

    it("sets aria-disabled when disabled", async () => {
      await renderSwitch({ disabled: true });
      expect(theSwitch().props["aria-disabled"]).toBe(true);
    });

    it.each([" ", "Enter"])("toggles with the %j key", async (key) => {
      const { onValueChange } = await renderSwitch({ value: false });
      await fireEvent(theSwitch(), "keyDown", { key, preventDefault: jest.fn() });
      expect(onValueChange).toHaveBeenCalledWith(true);
    });

    it("ignores the keyboard when disabled", async () => {
      const { onValueChange } = await renderSwitch({ value: false, disabled: true });
      await fireEvent(theSwitch(), "keyDown", { key: " ", preventDefault: jest.fn() });
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it("stays in the tab order", async () => {
      await renderSwitch();
      expect(theSwitch().props.focusable).not.toBe(false);
      expect(theSwitch().props.tabIndex).not.toBe(-1);
    });
  });
});

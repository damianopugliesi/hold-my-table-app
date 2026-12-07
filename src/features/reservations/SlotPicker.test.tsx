/**
 * Task 05-03: SlotPicker (AC 2).
 *
 * Assumed API (named export `SlotPicker` of './SlotPicker'):
 *   <SlotPicker slots={Slot[]} value={string} onChange={(slot: Slot) => ...} disabled? testID? />
 * - `value` is the `startAt` of the chosen slot, "" for none (the form's `time` field, task 01).
 * - Container `testID` default `new-reservation-slots` (radiogroup, found by testID, not
 *   `accessible`), each chip `new-reservation-slot-<HHmm>` with role `radio`, named with its
 *   time; when the slots come from more than one shift the name also holds the shift name and the
 *   chips are grouped under a visible shift name (shown once per shift). One shift: no shift name.
 * - Empty `slots`: the text `new.time.none` and no radio.
 * - Web (Platform.OS "web"): `aria-checked`, arrow keys move to the next / previous slot and call
 *   `onChange` with it (wrapping), as SegmentedControl.
 */
import { fireEvent, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { nameContaining } from "@/test/names";
import { renderWithTheme } from "@/test/renderWithTheme";
import { installWebDocument } from "@/test/webKeyboard";

import type { Slot } from "./slots";
import { SlotPicker } from "./SlotPicker";

const t = (key: string) => String(i18n.t(key as never));
const globals = globalThis as unknown as Record<string, unknown>;

afterEach(() => {
  delete globals.document;
  delete globals.window;
  jest.restoreAllMocks();
});

const slot = (time: string, shiftName: string, shiftId: string): Slot => ({
  time,
  startAt: `2026-12-11T${time}:00.000+01:00`,
  shiftId,
  shiftName,
});

const DINNER = [
  slot("19:30", "Dinner", "s1"),
  slot("19:45", "Dinner", "s1"),
  slot("20:00", "Dinner", "s1"),
];
const TWO_SHIFTS = [slot("12:30", "Lunch", "s0"), slot("13:00", "Lunch", "s0"), ...DINNER];

async function renderPicker(
  slots: Slot[],
  props: Partial<React.ComponentProps<typeof SlotPicker>> = {},
) {
  const onChange = jest.fn();
  const view = await renderWithTheme(
    <SlotPicker slots={slots} value="" onChange={onChange} {...props} />,
  );
  return { ...view, onChange };
}

const group = () => screen.getByTestId("new-reservation-slots");

describe("SlotPicker", () => {
  it("is a radiogroup, not a single accessible element, with one radio per slot", async () => {
    await renderPicker(DINNER);
    expect(group().props.accessibilityRole).toBe("radiogroup");
    expect(group().props.accessible).not.toBe(true);
    expect(group().props.accessibilityLabel).toBe(t("reservations:new.time.label"));
    expect(within(group()).getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByTestId("new-reservation-slot-1930")).toBeOnTheScreen();
    expect(screen.getByTestId("new-reservation-slot-2000")).toBeOnTheScreen();
  });

  it("names a radio with its time, without the shift when there is one shift", async () => {
    await renderPicker(DINNER);
    const radio = within(group()).getByRole("radio", { name: nameContaining("19:45") });
    expect(radio.props.accessibilityLabel).not.toContain("Dinner");
    expect(screen.queryByText("Dinner")).toBeNull();
  });

  it("with several shifts: names include the time and the shift, grouped under the shift name", async () => {
    await renderPicker(TWO_SHIFTS);
    expect(within(group()).getAllByRole("radio")).toHaveLength(5);
    expect(
      within(group()).getByRole("radio", { name: nameContaining("12:30", "Lunch") }),
    ).toBeOnTheScreen();
    expect(
      within(group()).getByRole("radio", { name: nameContaining("20:00", "Dinner") }),
    ).toBeOnTheScreen();
    // Visible group headings, one per shift.
    expect(within(group()).getAllByText("Lunch")).toHaveLength(1);
    expect(within(group()).getAllByText("Dinner")).toHaveLength(1);
  });

  it("checks only the slot whose startAt is the value", async () => {
    await renderPicker(DINNER, { value: DINNER[1].startAt });
    const checked = screen.getAllByRole("radio", { checked: true });
    expect(checked).toHaveLength(1);
    expect(checked[0]).toBe(screen.getByTestId("new-reservation-slot-1945"));
  });

  it("nothing is checked without a value", async () => {
    await renderPicker(DINNER);
    expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0);
  });

  it("calls onChange with the whole slot when a chip is pressed", async () => {
    const { onChange } = await renderPicker(DINNER);
    await fireEvent.press(screen.getByTestId("new-reservation-slot-2000"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(DINNER[2]);
  });

  it("is controlled: pressing does not move the check by itself", async () => {
    await renderPicker(DINNER, { value: DINNER[0].startAt });
    await fireEvent.press(screen.getByTestId("new-reservation-slot-2000"));
    expect(screen.getByTestId("new-reservation-slot-1930")).toBeChecked();
  });

  it("disabled: chips report disabled and onChange is not called", async () => {
    const { onChange } = await renderPicker(DINNER, { disabled: true });
    for (const radio of screen.getAllByRole("radio")) expect(isDisabled(radio)).toBe(true);
    await fireEvent.press(screen.getByTestId("new-reservation-slot-2000"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("chips are at least 44 pt high", async () => {
    await renderPicker(DINNER);
    const style = Object.assign(
      {},
      ...[screen.getByTestId("new-reservation-slot-1930").props.style].flat(Infinity),
    ) as { minHeight?: number; height?: number };
    expect(style.minHeight ?? style.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  it("empty: shows the no-shift text and no radio", async () => {
    await renderPicker([]);
    expect(screen.getByText(t("reservations:new.time.none"))).toBeOnTheScreen();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("non-empty: does not show the no-shift text", async () => {
    await renderPicker(DINNER);
    expect(screen.queryByText(t("reservations:new.time.none"))).toBeNull();
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(<SlotPicker slots={DINNER} value="" onChange={jest.fn()} />, scheme);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
  });

  describe("web", () => {
    beforeEach(() => {
      installWebDocument();
    });

    it("exposes aria-checked on every chip", async () => {
      await renderPicker(DINNER, { value: DINNER[2].startAt });
      expect(screen.getByTestId("new-reservation-slot-2000").props["aria-checked"]).toBe(true);
      expect(screen.getByTestId("new-reservation-slot-1930").props["aria-checked"]).toBe(false);
    });

    it.each([
      ["ArrowRight", 1, 2],
      ["ArrowDown", 1, 2],
      ["ArrowLeft", 1, 0],
      ["ArrowUp", 1, 0],
      ["ArrowRight", 2, 0],
      ["ArrowLeft", 0, 2],
    ])("%s from chip %i selects chip %i", async (key, from, to) => {
      const { onChange } = await renderPicker(DINNER, { value: DINNER[from].startAt });
      const preventDefault = jest.fn();
      const current = screen.getByTestId(
        `new-reservation-slot-${DINNER[from].time.replace(":", "")}`,
      );
      await fireEvent(current, "keyDown", { key, preventDefault, nativeEvent: { key } });
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(DINNER[to]);
      expect(preventDefault).toHaveBeenCalled();
    });

    it.each([" ", "Enter", "Spacebar"])("key %j on the focused chip selects it", async (key) => {
      const { onChange } = await renderPicker(DINNER);
      const preventDefault = jest.fn();
      await fireEvent(screen.getByTestId("new-reservation-slot-1930"), "keyDown", {
        key,
        preventDefault,
        nativeEvent: { key },
      });
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(DINNER[0]);
      expect(preventDefault).toHaveBeenCalled();
    });

    it.each([" ", "Enter"])("disabled: key %j does nothing", async (key) => {
      const { onChange } = await renderPicker(DINNER, { disabled: true });
      await fireEvent(screen.getByTestId("new-reservation-slot-1930"), "keyDown", {
        key,
        nativeEvent: { key },
      });
      expect(onChange).not.toHaveBeenCalled();
    });

    it("ignores other keys", async () => {
      const { onChange } = await renderPicker(DINNER, { value: DINNER[0].startAt });
      await fireEvent(screen.getByTestId("new-reservation-slot-1930"), "keyDown", {
        key: "a",
        nativeEvent: { key: "a" },
      });
      expect(onChange).not.toHaveBeenCalled();
    });

    it("disabled: arrow keys do nothing", async () => {
      const { onChange } = await renderPicker(DINNER, { value: DINNER[0].startAt, disabled: true });
      await fireEvent(screen.getByTestId("new-reservation-slot-1930"), "keyDown", {
        key: "ArrowRight",
        nativeEvent: { key: "ArrowRight" },
      });
      expect(onChange).not.toHaveBeenCalled();
    });
  });
});

/**
 * Task 05-08 (task 05-03 review note 4): the checked chip is readable. Measured on what is
 * rendered (the text colour and the chip background after StyleSheet flattening), in both
 * schemes, against the WCAG AA ratio for text. It does not say which tokens to use.
 */
describe("SlotPicker checked chip contrast (task 05-08)", () => {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => {
    const h = hex.replace("#", "");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it.each(["light", "dark"] as const)(
    "text on the checked chip is at least 4.5:1 (%s)",
    async (scheme) => {
      await renderWithTheme(
        <SlotPicker slots={DINNER} value={DINNER[1].startAt} onChange={jest.fn()} />,
        scheme,
      );
      const chip = screen.getByTestId("new-reservation-slot-1945");
      const background = StyleSheet.flatten(chip.props.style)?.backgroundColor;
      const text = within(chip).getByText("19:45");
      const color = StyleSheet.flatten(text.props.style)?.color;
      expect(String(background)).toMatch(/^#[0-9a-f]{6}$/i);
      expect(String(color)).toMatch(/^#[0-9a-f]{6}$/i);
      expect(ratio(String(color), String(background))).toBeGreaterThanOrEqual(4.5);
    },
  );
});

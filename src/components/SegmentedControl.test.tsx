/**
 * Task 03-03: SegmentedControl.
 *
 * Assumed API of './SegmentedControl' (named export `SegmentedControl`):
 *
 *   <SegmentedControl
 *     label="..."                       accessible name of the group
 *     testID?                           testID of the group container (new optional prop)
 *     options={[{ value: 'a', label: 'A' }, ...]}
 *     value="a"                         controlled; exactly one option selected
 *     onChange={(value) => ...}         called with the pressed option's value
 *     disabled?                         no option can be pressed; each option reports disabled
 *   />
 *
 * Semantics: the container (found by testID, NOT by role: `accessible` on it would merge the radios
 * into one element on iOS / Android) has `accessibilityRole="radiogroup"` and
 * `accessibilityLabel={label}` and must NOT be `accessible`; each option has role `radio`,
 * named by its label, with `accessibilityState.checked` true only for the selected one.
 */
import { fireEvent, screen, within } from "@testing-library/react-native";

import { isDisabled } from "@/test/a11y";
import { renderWithTheme } from "@/test/renderWithTheme";

import { SegmentedControl } from "./SegmentedControl";

const OPTIONS = [
  { value: "AUTO", label: "First option" },
  { value: "MANUAL", label: "Second option" },
];

afterEach(() => jest.restoreAllMocks());

async function renderControl(props: Partial<React.ComponentProps<typeof SegmentedControl>> = {}) {
  const onChange = jest.fn();
  const view = await renderWithTheme(
    <SegmentedControl
      label="Group label"
      testID="segmented-control"
      options={OPTIONS}
      value="AUTO"
      onChange={onChange}
      {...props}
    />,
  );
  return { ...view, onChange };
}

describe("SegmentedControl", () => {
  it("is a radio group named by its label with one radio per option", async () => {
    await renderControl();
    const group = screen.getByTestId("segmented-control");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(group.props.accessibilityLabel).toBe("Group label");
    // Not a single accessible element: the radios must stay reachable by screen readers.
    expect(group.props.accessible).not.toBe(true);
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    expect(within(group).getByRole("radio", { name: "First option" })).toBeOnTheScreen();
    expect(within(group).getByRole("radio", { name: "Second option" })).toBeOnTheScreen();
  });

  it("marks only the option matching value as checked", async () => {
    await renderControl({ value: "MANUAL" });
    expect(screen.getByRole("radio", { name: "Second option", checked: true })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "First option", checked: false })).toBeOnTheScreen();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
  });

  it("follows value on rerender", async () => {
    const { rerender, onChange } = await renderControl();
    await rerender(
      <SegmentedControl label="Group label" options={OPTIONS} value="MANUAL" onChange={onChange} />,
    );
    expect(screen.getByRole("radio", { name: "Second option", checked: true })).toBeOnTheScreen();
  });

  it("calls onChange with the value of the pressed option", async () => {
    const { onChange } = await renderControl();
    await fireEvent.press(screen.getByRole("radio", { name: "Second option" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("MANUAL");
  });

  it("does not change its own selection (controlled)", async () => {
    await renderControl();
    await fireEvent.press(screen.getByRole("radio", { name: "Second option" }));
    expect(screen.getByRole("radio", { name: "First option", checked: true })).toBeOnTheScreen();
  });

  it("disabled: options report disabled and onChange is not called", async () => {
    const { onChange } = await renderControl({ disabled: true });
    for (const radio of screen.getAllByRole("radio")) {
      expect(isDisabled(radio)).toBe(true);
    }
    await fireEvent.press(screen.getByRole("radio", { name: "Second option" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("enabled: options are not disabled", async () => {
    await renderControl();
    for (const radio of screen.getAllByRole("radio")) {
      expect(isDisabled(radio)).toBe(false);
    }
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(
      <SegmentedControl
        label="Group label"
        testID="segmented-control"
        options={OPTIONS}
        value="AUTO"
        onChange={jest.fn()}
      />,
      scheme,
    );
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });
});

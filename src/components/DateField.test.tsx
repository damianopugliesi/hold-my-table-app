/**
 * Task 05-03: DateField, native / Jest variant (`DateField.tsx`).
 *
 * Assumed API (named export `DateField`):
 *   <DateField label value="YYYY-MM-DD" min="YYYY-MM-DD" onChange={(value: string) => ...}
 *              error? disabled? testID? />
 * - The `TextInput` is named by `label` (accessibilityLabel), shows `value`, asks for a numeric
 *   keyboard. Dashes are inserted while typing: the digits "20261220" give "2026-12-20", a partial
 *   entry "202612" gives "2026-12". `onChange` receives the formatted text on every change.
 * - `error` (text) is shown once; the input has `aria-invalid` true only with an error. A date
 *   before `min` is not blocked here: the form schema reports it (task 04).
 * - `disabled`: the input is not editable.
 */
import { fireEvent, screen } from "@testing-library/react-native";

import { renderWithTheme } from "@/test/renderWithTheme";

import { DateField } from "./DateField";

afterEach(() => jest.restoreAllMocks());

async function renderField(props: Partial<React.ComponentProps<typeof DateField>> = {}) {
  const onChange = jest.fn();
  const view = await renderWithTheme(
    <DateField
      label="Date label"
      testID="date-field"
      value="2026-12-11"
      min="2026-12-05"
      onChange={onChange}
      {...props}
    />,
  );
  return { ...view, onChange };
}

const input = () => screen.getByLabelText("Date label");

describe("DateField (native)", () => {
  it("is an input named by its label and showing the value", async () => {
    await renderField();
    expect(input()).toHaveDisplayValue("2026-12-11");
  });

  it("asks for a numeric keyboard", async () => {
    await renderField();
    const kb = String(input().props.keyboardType ?? "");
    expect(/numeric|number/.test(kb) || input().props.inputMode === "numeric").toBe(true);
  });

  it("inserts the dashes while typing and reports the formatted text", async () => {
    const { onChange } = await renderField({ value: "" });
    await fireEvent.changeText(input(), "20261220");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-20");
    await fireEvent.changeText(input(), "202612");
    expect(onChange).toHaveBeenLastCalledWith("2026-12");
    await fireEvent.changeText(input(), "2026");
    expect(onChange).toHaveBeenLastCalledWith("2026");
  });

  it("keeps a typed full date unchanged", async () => {
    const { onChange } = await renderField({ value: "" });
    await fireEvent.changeText(input(), "2026-12-20");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-20");
  });

  it("does not take letters or more than eight digits", async () => {
    const { onChange } = await renderField({ value: "" });
    await fireEvent.changeText(input(), "2026ab12-20999");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-20");
  });

  it("is controlled: it shows the value it is given", async () => {
    const { rerender, onChange } = await renderField();
    await fireEvent.changeText(input(), "20270101");
    expect(input()).toHaveDisplayValue("2026-12-11");
    await rerender(<DateField label="Date label" value="2027-01-01" onChange={onChange} />);
    expect(input()).toHaveDisplayValue("2027-01-01");
  });

  it("aria-invalid only with an error, and the error text is shown once", async () => {
    const { rerender, onChange } = await renderField();
    expect(input().props["aria-invalid"]).not.toBe(true);
    expect(screen.queryByText("Date is in the past")).toBeNull();
    await rerender(
      <DateField
        label="Date label"
        value="2026-12-01"
        onChange={onChange}
        error="Date is in the past"
      />,
    );
    expect(input().props["aria-invalid"]).toBe(true);
    expect(screen.getAllByText("Date is in the past")).toHaveLength(1);
  });

  it("disabled: the input is not editable", async () => {
    await renderField({ disabled: true });
    expect(input().props.editable).toBe(false);
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(
      <DateField label="Date label" value="2026-12-11" onChange={jest.fn()} />,
      scheme,
    );
    expect(screen.getByLabelText("Date label")).toBeOnTheScreen();
  });
});

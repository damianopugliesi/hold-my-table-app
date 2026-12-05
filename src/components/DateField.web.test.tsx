/**
 * Task 05-03: DateField, web variant (`DateField.web.tsx`), imported explicitly because Jest
 * resolves the native file by default. The platform is switched to web with `installWebDocument`.
 *
 * Assumed API: the same props as `DateField.tsx`. It renders a native `<input type="date">`
 * (react-native-web, no dependency): `type="date"`, `value`, `min`, `aria-invalid` only with an
 * error, `disabled`. `testID` is on the input or on an ancestor of it (the test finds the
 * `type="date"` element at or below the testID). `onChange` is called with the input's
 * `YYYY-MM-DD` (`event.target.value`); an empty value (cleared) calls `onChange("")`.
 * The label is associated with the input (`aria-label`, `aria-labelledby` or `htmlFor`).
 */
import { fireEvent, screen } from "@testing-library/react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { renderWithTheme } from "@/test/renderWithTheme";
import { installWebDocument } from "@/test/webKeyboard";

import { DateField } from "./DateField.web";

const globals = globalThis as unknown as Record<string, unknown>;

beforeEach(() => {
  installWebDocument();
});

afterEach(() => {
  delete globals.document;
  delete globals.window;
  jest.restoreAllMocks();
});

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

function dateInput(): ReactTestInstance {
  const root = screen.getByTestId("date-field") as unknown as ReactTestInstance;
  const found = [root, ...root.findAll(() => true)].find((node) => node.props.type === "date");
  if (!found) throw new Error("no type=date element under the testID");
  return found;
}

describe("DateField (web)", () => {
  it("renders a date input with the value and the min attribute", async () => {
    await renderField();
    expect(dateInput().props.value).toBe("2026-12-11");
    expect(dateInput().props.min).toBe("2026-12-05");
  });

  it("is named by its label", async () => {
    await renderField();
    expect(screen.getByText("Date label")).toBeOnTheScreen();
    const props = dateInput().props;
    expect(props["aria-label"] ?? props["aria-labelledby"] ?? props.id).toBeTruthy();
  });

  it("calls onChange with the YYYY-MM-DD of the input", async () => {
    const { onChange } = await renderField();
    await fireEvent(dateInput(), "change", {
      target: { value: "2026-12-20" },
      currentTarget: { value: "2026-12-20" },
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("2026-12-20");
  });

  it("aria-invalid only with an error, and the error text is shown once", async () => {
    const { rerender, onChange } = await renderField();
    expect(dateInput().props["aria-invalid"]).not.toBe(true);
    await rerender(
      <DateField
        label="Date label"
        testID="date-field"
        value="2026-12-01"
        onChange={onChange}
        error="Date is in the past"
      />,
    );
    expect(dateInput().props["aria-invalid"]).toBe(true);
    expect(screen.getAllByText("Date is in the past")).toHaveLength(1);
  });

  it("disabled: the input is disabled", async () => {
    await renderField({ disabled: true });
    expect(dateInput().props.disabled).toBe(true);
  });
});

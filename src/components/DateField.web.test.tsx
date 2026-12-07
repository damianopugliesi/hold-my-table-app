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
import type { TestInstance } from "test-renderer";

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

function dateInput(): TestInstance {
  const root = screen.getByTestId("date-field");
  const found = [root, ...root.queryAll(() => true)].find((node) => node.props.type === "date");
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

/**
 * Task 05-08 (ADR 008): on the web the error is linked to the input. With an error the input has
 * `aria-describedby` and `aria-errormessage`, both naming the id of the element that holds the
 * error text (read as the `id` prop, or `nativeID`, of that element). The ids are unique per
 * instance. Without an error neither attribute is present. How the id is generated is free.
 */
const idOf = (node: TestInstance): unknown => node.props.id ?? node.props.nativeID;

function errorElementOf(container: TestInstance, input: TestInstance): TestInstance {
  const describedBy = input.props["aria-describedby"];
  expect(typeof describedBy).toBe("string");
  expect(describedBy).not.toBe("");
  expect(input.props["aria-errormessage"]).toBe(describedBy);
  const matches = [container, ...container.queryAll(() => true)].filter(
    (node) => idOf(node) === describedBy && node !== input,
  );
  expect(matches.length).toBeGreaterThan(0);
  return matches[0] as TestInstance;
}

function inputIn(testID: string): TestInstance {
  const root = screen.getByTestId(testID);
  const found = [root, ...root.queryAll(() => true)].find((node) => node.props.type === "date");
  if (!found) throw new Error("no type=date element under the testID");
  return found;
}

describe("DateField (web) error link (task 05-08)", () => {
  it("with an error the input points at the element holding the error text", async () => {
    await renderField({ error: "Date is in the past" });
    const target = errorElementOf(screen.getByTestId("date-field"), dateInput());
    expect(target).toHaveTextContent("Date is in the past");
  });

  it("without an error the input has neither attribute", async () => {
    await renderField();
    expect(dateInput().props["aria-describedby"]).toBeUndefined();
    expect(dateInput().props["aria-errormessage"]).toBeUndefined();
  });

  it("the link follows the error: added, then removed", async () => {
    const { rerender, onChange } = await renderField();
    await rerender(
      <DateField label="Date label" testID="date-field" value="" onChange={onChange} error="Bad" />,
    );
    expect(errorElementOf(screen.getByTestId("date-field"), dateInput())).toHaveTextContent("Bad");
    await rerender(
      <DateField label="Date label" testID="date-field" value="" onChange={onChange} />,
    );
    expect(dateInput().props["aria-describedby"]).toBeUndefined();
    expect(dateInput().props["aria-errormessage"]).toBeUndefined();
  });

  it("two mounted fields with errors get different ids, each pointing at its own text", async () => {
    await renderWithTheme(
      <>
        <DateField label="First" testID="first" value="" onChange={jest.fn()} error="Error one" />
        <DateField label="Second" testID="second" value="" onChange={jest.fn()} error="Error two" />
      </>,
    );
    const first = inputIn("first");
    const second = inputIn("second");
    expect(first.props["aria-describedby"]).not.toBe(second.props["aria-describedby"]);
    expect(errorElementOf(screen.getByTestId("first"), first)).toHaveTextContent("Error one");
    expect(errorElementOf(screen.getByTestId("second"), second)).toHaveTextContent("Error two");
  });
});

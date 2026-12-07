/**
 * Task 05-03: PhoneField (AC 3).
 *
 * Assumed API (named export `PhoneField` of './PhoneField'):
 *   <PhoneField value={{ countryCode: "+39", number: "333 123 4567" }}
 *               onChange={(value: { countryCode: string; number: string }) => ...}
 *               error? disabled? testID? />
 * - Two text inputs inside the container (`testID`, default `new-reservation-phone`): the country
 *   code named `new.guest.countryCode` (numeric keyboard) and the number named `new.guest.phone`
 *   (`keyboardType="phone-pad"`), so two distinct accessible names; the container is not a
 *   labelled input. Each change calls `onChange` with BOTH parts (the other one unchanged).
 *   The text is passed through as typed (the schema normalises, task 01); the default "+39" is
 *   the form's default value, not applied by the component.
 * - Hint `new.guest.phoneHint` below the inputs when there is no error.
 * - `error` (text): shown exactly once for the pair, both inputs `aria-invalid` true; without an
 *   error neither is invalid.
 */
import { fireEvent, screen, within } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { renderWithTheme } from "@/test/renderWithTheme";
import { installWebDocument } from "@/test/webKeyboard";

import { PhoneField } from "./PhoneField";

const t = (key: string) => String(i18n.t(key as never));

async function renderField(props: Partial<React.ComponentProps<typeof PhoneField>> = {}) {
  const onChange = jest.fn();
  const view = await renderWithTheme(
    <PhoneField
      testID="phone-field"
      value={{ countryCode: "+39", number: "333 123 4567" }}
      onChange={onChange}
      {...props}
    />,
  );
  return { ...view, onChange };
}

const field = () => within(screen.getByTestId("phone-field"));
const code = () => field().getByLabelText(t("reservations:new.guest.countryCode"));
const number = () => field().getByLabelText(t("reservations:new.guest.phone"));

describe("PhoneField", () => {
  it("has two inputs with distinct names showing the two parts", async () => {
    await renderField();
    expect(code()).toHaveDisplayValue("+39");
    expect(number()).toHaveDisplayValue("333 123 4567");
    expect(code()).not.toBe(number());
    expect(t("reservations:new.guest.countryCode")).not.toBe(t("reservations:new.guest.phone"));
  });

  it("shows the visible label once", async () => {
    await renderField();
    expect(field().getAllByText(t("reservations:new.guest.phone"))).toHaveLength(1);
  });

  it("asks for a numeric keyboard on the code and a phone pad on the number", async () => {
    await renderField();
    const kb = String(code().props.keyboardType ?? "");
    expect(/numeric|number/.test(kb) || code().props.inputMode === "numeric").toBe(true);
    expect(number().props.keyboardType).toBe("phone-pad");
  });

  it("typing in the number calls onChange with both parts", async () => {
    const { onChange } = await renderField();
    await fireEvent.changeText(number(), "320 555 1234");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ countryCode: "+39", number: "320 555 1234" });
  });

  it("typing in the country code calls onChange with both parts", async () => {
    const { onChange } = await renderField();
    await fireEvent.changeText(code(), "+44");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ countryCode: "+44", number: "333 123 4567" });
  });

  it("is controlled: shows the new value after a rerender only", async () => {
    const { rerender, onChange } = await renderField();
    await fireEvent.changeText(number(), "1");
    expect(number()).toHaveDisplayValue("333 123 4567");
    await rerender(
      <PhoneField
        testID="phone-field"
        value={{ countryCode: "+44", number: "1" }}
        onChange={onChange}
      />,
    );
    expect(code()).toHaveDisplayValue("+44");
    expect(number()).toHaveDisplayValue("1");
  });

  it("without an error: nothing is invalid and the format hint is shown", async () => {
    await renderField();
    expect(code().props["aria-invalid"]).not.toBe(true);
    expect(number().props["aria-invalid"]).not.toBe(true);
    expect(screen.getByText(t("reservations:new.guest.phoneHint"))).toBeOnTheScreen();
  });

  it("with an error: both inputs are invalid and the error is announced once", async () => {
    await renderField({ error: "Phone is not valid" });
    expect(code().props["aria-invalid"]).toBe(true);
    expect(number().props["aria-invalid"]).toBe(true);
    expect(screen.getAllByText("Phone is not valid")).toHaveLength(1);
    // Not repeated in the accessible names of the inputs either.
    expect(String(code().props.accessibilityLabel)).not.toContain("Phone is not valid");
    expect(String(number().props.accessibilityLabel)).not.toContain("Phone is not valid");
  });

  it("disabled: both inputs are not editable", async () => {
    await renderField({ disabled: true });
    expect(code().props.editable).toBe(false);
    expect(number().props.editable).toBe(false);
  });

  it.each(["light", "dark"] as const)("renders in the %s scheme", async (scheme) => {
    await renderWithTheme(
      <PhoneField
        testID="phone-field"
        value={{ countryCode: "+39", number: "" }}
        onChange={jest.fn()}
      />,
      scheme,
    );
    expect(screen.getByTestId("phone-field")).toBeOnTheScreen();
  });
});

/**
 * Task 05-08 (ADR 008): web only. With an error both inputs have `aria-describedby` and
 * `aria-errormessage` naming the id (`id` or `nativeID` prop) of the one shared error text;
 * without an error neither input has them; two mounted fields get different ids. On native
 * nothing is added.
 */
describe("PhoneField error link (task 05-08)", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const idOf = (node: { props: Record<string, unknown> }) => node.props.id ?? node.props.nativeID;

  function textFor(testID: string, input: { props: Record<string, unknown> }) {
    const describedBy = input.props["aria-describedby"];
    expect(typeof describedBy).toBe("string");
    expect(describedBy).not.toBe("");
    expect(input.props["aria-errormessage"]).toBe(describedBy);
    const root = screen.getByTestId(testID);
    const matches = [root, ...root.queryAll(() => true)].filter(
      (node) => idOf(node) === describedBy && node !== input,
    );
    expect(matches.length).toBeGreaterThan(0);
    return { describedBy, element: matches[0] };
  }

  describe("on the web", () => {
    beforeEach(() => {
      installWebDocument();
    });
    afterEach(() => {
      delete globals.document;
      delete globals.window;
      jest.restoreAllMocks();
    });

    it("both inputs point at the one shared error text", async () => {
      await renderField({ error: "Phone is not valid" });
      const a = textFor("phone-field", code());
      const b = textFor("phone-field", number());
      expect(a.describedBy).toBe(b.describedBy);
      expect(a.element).toBe(b.element);
      expect(a.element).toHaveTextContent("Phone is not valid");
      expect(field().getAllByText("Phone is not valid")).toHaveLength(1);
    });

    it("without an error neither input has the attributes (hint shown)", async () => {
      await renderField();
      for (const input of [code(), number()]) {
        expect(input.props["aria-describedby"]).toBeUndefined();
        expect(input.props["aria-errormessage"]).toBeUndefined();
      }
    });

    it("two mounted fields have different error ids", async () => {
      await renderWithTheme(
        <>
          <PhoneField
            testID="phone-a"
            value={{ countryCode: "+39", number: "" }}
            onChange={jest.fn()}
            error="Error A"
          />
          <PhoneField
            testID="phone-b"
            value={{ countryCode: "+39", number: "" }}
            onChange={jest.fn()}
            error="Error B"
          />
        </>,
      );
      const inputsOf = (testID: string) =>
        within(screen.getByTestId(testID)).getAllByLabelText(
          t("reservations:new.guest.phone"),
        )[0] as { props: Record<string, unknown> };
      const a = textFor("phone-a", inputsOf("phone-a"));
      const b = textFor("phone-b", inputsOf("phone-b"));
      expect(a.describedBy).not.toBe(b.describedBy);
      expect(a.element).toHaveTextContent("Error A");
      expect(b.element).toHaveTextContent("Error B");
    });
  });

  it("on native the inputs get no web aria link", async () => {
    await renderField({ error: "Phone is not valid" });
    for (const input of [code(), number()]) {
      expect(input.props["aria-describedby"]).toBeUndefined();
      expect(input.props["aria-errormessage"]).toBeUndefined();
    }
  });
});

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

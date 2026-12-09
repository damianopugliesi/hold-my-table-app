/**
 * Task 03-05: the `settings` strings of the restaurant and rules screens exist in Italian and
 * English, with the same keys (docs/tasks/03-setup-05-restaurant-rules.md, i18n).
 */
import { i18n } from "@/i18n";

import enSettings from "../../i18n/locales/en/settings.json";
import itSettings from "../../i18n/locales/it/settings.json";

const KEYS = [
  "restaurant.title",
  "restaurant.form.name",
  "restaurant.form.phone",
  "restaurant.form.addressLine",
  "restaurant.form.city",
  "restaurant.form.postalCode",
  "restaurant.actions.save",
  "restaurant.actions.cancel",
  "restaurant.saved",
  "restaurant.emptyValue",
  "restaurant.errors.nameRequired",
  "restaurant.errors.nameTooLong",
  "restaurant.errors.phoneRequired",
  "restaurant.errors.phoneInvalid",
  "restaurant.errors.addressLineRequired",
  "restaurant.errors.addressLineTooLong",
  "restaurant.errors.cityRequired",
  "restaurant.errors.cityTooLong",
  "restaurant.errors.postalCodeRequired",
  "restaurant.errors.postalCodeTooLong",
  "rules.title",
  "rules.confirmation.title",
  "rules.confirmation.switchLabel",
  "rules.confirmation.helperOn",
  "rules.confirmation.helperOff",
  "rules.confirmation.statusOn",
  "rules.confirmation.statusOff",
  "rules.confirmation.options.AUTO",
  "rules.confirmation.options.MANUAL",
];

const flat = (o: object, p = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? flat(v, `${p}${k}.`) : [`${p}${k}`],
  );

describe("settings strings for restaurant and rules", () => {
  it.each(["it", "en"])("settings.json (%s) has every key, not empty", (lng) => {
    for (const key of KEYS) {
      expect(i18n.exists(key, { ns: "settings", lng })).toBe(true);
      expect(String(i18n.t(`settings:${key}` as never, { lng } as never)).trim()).not.toBe("");
    }
  });

  it("it and en have the same keys", () => {
    expect(flat(enSettings).sort()).toEqual(flat(itSettings).sort());
  });

  it("keeps the existing titles", () => {
    expect(i18n.t("settings:restaurant.title" as never, { lng: "it" } as never)).toBe("Locale");
    expect(i18n.t("settings:rules.title" as never, { lng: "it" } as never)).toBe(
      "Regole di prenotazione",
    );
  });
});

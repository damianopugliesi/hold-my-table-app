/** Task 03-06: every `floor:` / `common:` key the floor tests rely on exists in it and en. */
import { i18n } from "@/i18n";

const FLOOR_KEYS = [
  "title",
  "empty.title",
  "area.add",
  "area.menu",
  "area.tableCount",
  "area.kind.INDOOR",
  "area.kind.OUTDOOR",
  "area.kind.COUNTER",
  "area.form.createTitle",
  "area.form.editTitle",
  "area.form.name",
  "area.form.kind",
  "area.form.bookableOnline",
  "area.delete.title",
  "area.delete.confirm",
  "table.add",
  "table.menu",
  "table.seats",
  "table.counterSeats",
  "table.maxPerParty",
  "table.inactive",
  "table.kind.TABLE",
  "table.kind.COUNTER",
  "table.form.createTitle",
  "table.form.editTitle",
  "table.form.area",
  "table.form.label",
  "table.form.kind",
  "table.form.minSeats",
  "table.form.maxSeats",
  "table.form.maxPartySize",
  "table.form.active",
  "table.form.forceApply",
  "table.delete.title",
  "table.delete.confirm",
  "menu.edit",
  "menu.delete",
  "form.save",
  "form.cancel",
  "errors.AREA_IN_USE",
  "errors.TABLE_HAS_FUTURE_RESERVATIONS",
];

const COMMON_KEYS = [
  "errors.CONCURRENT_MODIFICATION",
  "errors.FORBIDDEN",
  "errors.NOT_FOUND",
  "errors.generic",
  "sheet.close",
  "state.readOnly",
  "state.offline",
];

describe.each(["it", "en"])("floor keys (%s)", (lng) => {
  it.each(FLOOR_KEYS)("floor:%s exists", (key) => {
    expect(i18n.exists(`floor:${key}`, { lng })).toBe(true);
  });
  it.each(COMMON_KEYS)("common:%s exists", (key) => {
    expect(i18n.exists(`common:${key}`, { lng })).toBe(true);
  });
  it("the interpolated keys use their variables", () => {
    const bundle = i18n.getResourceBundle(lng, "floor") as {
      table?: { seats?: string; counterSeats?: string; maxPerParty?: string };
      area?: { tableCount?: string };
    };
    expect(bundle.table?.seats).toContain("{{min}}");
    expect(bundle.table?.seats).toContain("{{max}}");
    expect(bundle.table?.counterSeats).toContain("{{seats}}");
    expect(bundle.table?.maxPerParty).toContain("{{max}}");
    expect(JSON.stringify(bundle.area?.tableCount)).toContain("count");
  });
});

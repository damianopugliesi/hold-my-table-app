/**
 * Task 05-05: TablePicker (docs/tasks/05-new-reservation-05-errors-force-table.md AC 4; chapter 05
 * Shared conventions: Form rules "Capacity (never forced)" and "tableIds"). Backend: E7-2 (a table
 * chosen by the manager), E8-7 (real seat capacity is never forced).
 *
 * Assumed API of `./TablePicker` (named export `TablePicker`):
 *   <TablePicker
 *     tables={Table[]} areas={Area[]}
 *     areaKind={"INDOOR" | "OUTDOOR" | "COUNTER" | null}   // the chosen area kind, null = any
 *     partySize={number}
 *     value={string}                                       // id of the chosen table, "" = automatic
 *     onChange={(tableId: string) => void}                 // "" = automatic
 *     disabled? testID? />
 *  - Container testID default `new-reservation-table` (a radiogroup, found by testID); every option
 *    is a `radio` named with its content. First option: `new.table.any` ("Assegna automaticamente"),
 *    checked when `value` is "". Then the ACTIVE tables of the areas of kind `areaKind` (all areas
 *    with null), ordered by the area's `sortOrder`, then the table's `sortOrder`.
 *  - Each option's name holds the table label, the area name and the seat range (min and max
 *    seats); the counter (`shared`) shows its area name and its group limit
 *    (`maxPartySize ?? maxSeats`) instead of a range. Tests look for those parts, never the phrase.
 *  - A table that does not fit the party (`tableFits`: `partySize` > the limit) is a disabled radio
 *    (`accessibilityState.disabled`, also `aria-disabled`) that shows `new.table.tooSmall`
 *    ({{max}} = the limit) inside the option and never calls `onChange`.
 *  - Controlled: when `partySize` or `areaKind` changes and `value` no longer fits or is no longer
 *    listed (also an inactive or unknown id), the picker calls `onChange("")` once.
 */
import { fireEvent, screen, within } from "@testing-library/react-native";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { nameContaining } from "@/test/names";
import { renderWithTheme } from "@/test/renderWithTheme";
import {
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  outdoorAreaFixture,
  tableFixture,
} from "@/test/setupHandlers";

import { TablePicker } from "./TablePicker";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

type Table = typeof tableFixture;

const table = (id: string, label: string, overrides: Partial<Table> = {}): Table => ({
  ...tableFixture,
  id: `bbbbbbbb-0000-4000-8000-0000000000${id}`,
  label,
  ...overrides,
});

// Areas by sortOrder: Sala 0, Bancone omakase 1, Terrazza 2. The array order is deliberately mixed.
const AREAS = [outdoorAreaFixture, areaFixture, counterAreaFixture];

const SALA_2 = table("12", "S-due", { sortOrder: 1, minSeats: 2, maxSeats: 6 });
const SALA_1 = table("11", "S-uno", { sortOrder: 0, minSeats: 2, maxSeats: 4 });
const TERRACE = table("21", "E-uno", {
  areaId: outdoorAreaFixture.id,
  sortOrder: 0,
  minSeats: 1,
  maxSeats: 3,
});
const COUNTER = { ...counterTableFixture, label: "Omakase", sortOrder: 0 };
const INACTIVE = table("99", "X-spento", { active: false, sortOrder: 5 });
const TABLES = [TERRACE, COUNTER, SALA_2, INACTIVE, SALA_1];

type Props = React.ComponentProps<typeof TablePicker>;

async function renderPicker(props: Partial<Props> = {}) {
  const onChange = jest.fn();
  const base: Props = {
    tables: TABLES,
    areas: AREAS,
    areaKind: null,
    partySize: 2,
    value: "",
    onChange,
  };
  const view = await renderWithTheme(<TablePicker {...base} {...props} />);
  const rerender = (next: Partial<Props>) =>
    view.rerender(<TablePicker {...base} {...props} {...next} />);
  return { ...view, onChange, rerender };
}

const group = () => screen.getByTestId("new-reservation-table");
const radios = () => within(group()).getAllByRole("radio");
const option = (...parts: string[]) =>
  within(group()).getByRole("radio", { name: nameContaining(...parts) });
const autoOption = () =>
  within(group()).getByRole("radio", { name: t("reservations:new.table.any") });
const names = () => radios().map((r) => String(r.props.accessibilityLabel));

describe("TablePicker options", () => {
  it("starts with 'Assegna automaticamente', checked by default", async () => {
    await renderPicker();
    expect(names()[0]).toBe(t("reservations:new.table.any"));
    expect(autoOption()).toBeChecked();
    expect(option("S-uno")).not.toBeChecked();
  });

  it("with no area kind lists every active table by area sortOrder, then table sortOrder", async () => {
    await renderPicker();
    // Sala (S-uno 0, S-due 1), Bancone (Omakase), Terrazza (E-uno); the inactive table is absent.
    expect(names()).toEqual([
      t("reservations:new.table.any"),
      expect.stringContaining("S-uno"),
      expect.stringContaining("S-due"),
      expect.stringContaining("Omakase"),
      expect.stringContaining("E-uno"),
    ]);
    expect(within(group()).queryByText("X-spento", { exact: false })).toBeNull();
  });

  it("with an area kind lists only the tables of the areas of that kind", async () => {
    await renderPicker({ areaKind: "INDOOR" });
    expect(names()).toEqual([
      t("reservations:new.table.any"),
      expect.stringContaining("S-uno"),
      expect.stringContaining("S-due"),
    ]);
  });

  it("an area kind with no table leaves only the automatic option", async () => {
    await renderPicker({ areaKind: "INDOOR", tables: [TERRACE] });
    expect(names()).toEqual([t("reservations:new.table.any")]);
  });

  it("each table is named with its label, its area and its seats", async () => {
    await renderPicker();
    const sala = option("S-uno");
    expect(sala.props.accessibilityLabel).toEqual(
      expect.stringMatching(nameContaining("S-uno", areaFixture.name, "2", "4")),
    );
    expect(option("E-uno").props.accessibilityLabel).toEqual(
      expect.stringMatching(nameContaining("E-uno", outdoorAreaFixture.name, "1", "3")),
    );
  });

  it("the counter shows its area and its group limit, not a seat range", async () => {
    await renderPicker({ tables: [{ ...COUNTER, maxSeats: 8, maxPartySize: 4 }] });
    const label = String(option("Omakase").props.accessibilityLabel);
    expect(label).toEqual(expect.stringMatching(nameContaining(counterAreaFixture.name, "4")));
    expect(label).not.toContain("8");
  });

  it("the counter without maxPartySize shows maxSeats as its limit", async () => {
    await renderPicker({ tables: [{ ...COUNTER, maxSeats: 8, maxPartySize: null }] });
    expect(option("Omakase").props.accessibilityLabel).toEqual(
      expect.stringMatching(nameContaining("8")),
    );
  });

  it("pressing a table chooses it, pressing the automatic option clears it", async () => {
    const { onChange, rerender } = await renderPicker();
    await fireEvent.press(option("S-due"));
    expect(onChange).toHaveBeenLastCalledWith(SALA_2.id);

    await rerender({ value: SALA_2.id });
    expect(option("S-due")).toBeChecked();
    expect(autoOption()).not.toBeChecked();
    await fireEvent.press(autoOption());
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("is disabled as a whole while the form is saving", async () => {
    const { onChange } = await renderPicker({ disabled: true });
    for (const radio of radios()) expect(isDisabled(radio)).toBe(true);
    await fireEvent.press(option("S-uno"));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("TablePicker capacity (AC 4, never forced)", () => {
  it("a table too small for the party is disabled and says why", async () => {
    const { onChange } = await renderPicker({ partySize: 5 });
    const small = option("S-uno"); // max 4
    expect(isDisabled(small)).toBe(true);
    expect(
      within(small).getByText(t("reservations:new.table.tooSmall", { max: 4 }), { exact: false }),
    ).toBeOnTheScreen();
    await fireEvent.press(small);
    expect(onChange).not.toHaveBeenCalled();

    // Fits: not disabled and no reason.
    expect(isDisabled(option("S-due"))).toBe(false);
    expect(
      within(option("S-due")).queryByText(t("reservations:new.table.tooSmall", { max: 6 }), {
        exact: false,
      }),
    ).toBeNull();
    // The automatic option is never disabled.
    expect(isDisabled(autoOption())).toBe(false);
  });

  it("a party equal to the seats still fits", async () => {
    const { rerender } = await renderPicker({ partySize: 4 });
    expect(isDisabled(option("S-uno"))).toBe(false);
    await rerender({ partySize: 7 });
    expect(isDisabled(option("S-due"))).toBe(true);
  });

  it("the counter's limit is maxPartySize ?? maxSeats", async () => {
    await renderPicker({
      partySize: 5,
      tables: [{ ...COUNTER, maxSeats: 8, maxPartySize: 4 }],
    });
    const counter = option("Omakase");
    expect(isDisabled(counter)).toBe(true);
    expect(
      within(counter).getByText(t("reservations:new.table.tooSmall", { max: 4 }), { exact: false }),
    ).toBeOnTheScreen();
  });
});

describe("TablePicker clears a choice that no longer holds (AC 4)", () => {
  it("raising the party above the chosen table's seats calls onChange with ''", async () => {
    const { onChange, rerender } = await renderPicker({ value: SALA_1.id, partySize: 4 });
    expect(onChange).not.toHaveBeenCalled();
    await rerender({ partySize: 5 });
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("changing the area kind to one that does not list the table calls onChange with ''", async () => {
    const { onChange, rerender } = await renderPicker({ value: TERRACE.id });
    expect(onChange).not.toHaveBeenCalled();
    await rerender({ areaKind: "INDOOR" });
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("a choice that still fits and is still listed is kept", async () => {
    const { onChange, rerender } = await renderPicker({ value: SALA_2.id, partySize: 2 });
    await rerender({ partySize: 6 });
    await rerender({ areaKind: "INDOOR" });
    await rerender({ areaKind: null });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("a table that became inactive or unknown is cleared; no choice is never reported", async () => {
    const { onChange } = await renderPicker({ value: INACTIVE.id });
    expect(onChange).toHaveBeenCalledWith("");

    const second = await renderPicker({ value: "bbbbbbbb-0000-4000-8000-00000000ffff" });
    expect(second.onChange).toHaveBeenCalledWith("");

    const third = await renderPicker({ value: "" });
    expect(third.onChange).not.toHaveBeenCalled();
  });
});

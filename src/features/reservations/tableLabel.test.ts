/**
 * Task 04-10c: `tableLabel(item, tables, areas): string` lives in the reservations feature
 * (moved from `src/features/today/dashboard.ts`, same cases).
 */
import type { components } from "@/api/schema";
import { reservationItem } from "@/test/reservationHandlers";
import {
  areaFixture,
  counterAreaFixture,
  counterTableFixture,
  tableFixture,
} from "@/test/setupHandlers";

import { tableLabel } from "./tableLabel";

type Table = components["schemas"]["TableResponse"];

describe("tableLabel", () => {
  const areas = [areaFixture, counterAreaFixture];
  const t2: Table = { ...tableFixture, id: "bbbbbbbb-0000-4000-8000-000000000003", label: "T2" };
  const tables = [tableFixture, t2, counterTableFixture];

  it("is the table label and the area name", () => {
    const i = reservationItem({ tables: [{ id: tableFixture.id, label: "T1" }] });
    expect(tableLabel(i, tables, areas)).toBe(`T1 · ${areaFixture.name}`);
  });

  it("joins several tables with ' + '", () => {
    const i = reservationItem({
      tables: [
        { id: tableFixture.id, label: "T1" },
        { id: t2.id, label: "T2" },
      ],
    });
    expect(tableLabel(i, tables, areas)).toBe(
      `T1 · ${areaFixture.name} + T2 · ${areaFixture.name}`,
    );
  });

  it("a counter shows the area name only", () => {
    const i = reservationItem({
      tables: [{ id: counterTableFixture.id, label: counterTableFixture.label }],
    });
    expect(tableLabel(i, tables, areas)).toBe(counterAreaFixture.name);
  });

  it("an unknown table id shows the label only", () => {
    const i = reservationItem({
      tables: [{ id: "bbbbbbbb-0000-4000-8000-0000000000ff", label: "T9" }],
    });
    expect(tableLabel(i, tables, areas)).toBe("T9");
  });

  it("lookups not loaded yet: the labels only", () => {
    const i = reservationItem({ tables: [{ id: tableFixture.id, label: "T1" }] });
    expect(tableLabel(i, [], [])).toBe("T1");
  });
});

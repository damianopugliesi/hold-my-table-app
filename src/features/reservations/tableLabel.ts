import type { components } from "@/api/schema";

import type { ReservationItem } from "./api";

type Area = components["schemas"]["AreaResponse"];
type Table = components["schemas"]["TableResponse"];

/** `T3 · Sala`; several tables joined with ` + `; a counter shows the area name only. */
export function tableLabel(item: ReservationItem, tables: Table[], areas: Area[]): string {
  return item.tables
    .map((ref) => {
      const table = tables.find((t) => t.id === ref.id);
      if (!table) return ref.label;
      const area = areas.find((a) => a.id === table.areaId)?.name;
      if (!area) return ref.label;
      return table.kind === "COUNTER" ? area : `${ref.label} · ${area}`;
    })
    .join(" + ");
}

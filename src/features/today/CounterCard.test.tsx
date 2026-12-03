/**
 * Task 04-06: CounterCard, the omakase counter occupancy of Oggi
 * (docs/tasks/04-today-06-requests-counter-quick-seat.md AC 2; design M19: text, not colour,
 * carries the meaning).
 *
 * Contract of `src/features/today/CounterCard.tsx` (named export `CounterCard`):
 *  - Props: `lines: CounterOccupancy[]` (the result of `counterOccupancy(shift, tables, areas)`:
 *    `{ areaName, time: ISO | null, seats, maxSeats }`), `timezone: string` (restaurant zone).
 *  - No lines: renders nothing (`today-counter` absent).
 *  - Otherwise root `testID="today-counter"` with one line per entry, in the given order, each
 *    `testID="today-counter-line-<index>"` (0-based): the area name, the time as HH:mm in the
 *    restaurant zone (omitted when `time` is null) and `<seats>/<maxSeats>`, as text (the
 *    design reads "Bancone omakase · 19:00 · 8/10 posti").
 *  - Not interactive: no button, link or other pressable role inside.
 */
import { screen, within } from "@testing-library/react-native";

import { renderWithTheme } from "@/test/renderWithTheme";

import { CounterCard } from "./CounterCard";
import type { CounterOccupancy } from "./dashboard";

const line = (overrides: Partial<CounterOccupancy> = {}): CounterOccupancy => ({
  areaName: "Bancone omakase",
  time: "2026-12-03T18:00:00Z", // 19:00 in Europe/Rome
  seats: 8,
  maxSeats: 10,
  ...overrides,
});

const render = (lines: CounterOccupancy[], timezone = "Europe/Rome") =>
  renderWithTheme(<CounterCard lines={lines} timezone={timezone} />);

describe("CounterCard", () => {
  it("shows the area, the time in the restaurant zone and seats / max as text", async () => {
    await render([line()]);
    const card = screen.getByTestId("today-counter");
    expect(card).toHaveTextContent("Bancone omakase", { exact: false });
    expect(card).toHaveTextContent("19:00", { exact: false });
    expect(card).toHaveTextContent("8/10", { exact: false });
    expect(within(card).getAllByTestId(/^today-counter-line-/)).toHaveLength(1);
  });

  it("uses the restaurant zone, not the device zone", async () => {
    await render([line()], "America/New_York");
    expect(screen.getByTestId("today-counter")).toHaveTextContent("13:00", { exact: false });
  });

  it("shows one line per seating, in order", async () => {
    await render([
      line(),
      line({ time: "2026-12-03T20:15:00Z", seats: 3 }), // 21:15
    ]);
    const first = screen.getByTestId("today-counter-line-0");
    const second = screen.getByTestId("today-counter-line-1");
    expect(first).toHaveTextContent("19:00", { exact: false });
    expect(first).toHaveTextContent("8/10", { exact: false });
    expect(second).toHaveTextContent("21:15", { exact: false });
    expect(second).toHaveTextContent("3/10", { exact: false });
    expect(screen.queryByTestId("today-counter-line-2")).toBeNull();
  });

  it("without bookings shows the area and 0/10 and no time", async () => {
    await render([line({ time: null, seats: 0 })]);
    const row = screen.getByTestId("today-counter-line-0");
    expect(row).toHaveTextContent("Bancone omakase", { exact: false });
    expect(row).toHaveTextContent("0/10", { exact: false });
    // no HH:mm anywhere in the line
    expect(within(screen.getByTestId("today-counter")).queryByText(/\d{1,2}:\d{2}/)).toBeNull();
  });

  it("renders nothing when there are no lines", async () => {
    await render([]);
    expect(screen.queryByTestId("today-counter")).toBeNull();
  });

  it("is not pressable", async () => {
    await render([line()]);
    const card = within(screen.getByTestId("today-counter"));
    expect(card.queryAllByRole("button")).toHaveLength(0);
    expect(card.queryAllByRole("link")).toHaveLength(0);
  });
});

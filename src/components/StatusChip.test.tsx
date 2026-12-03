/**
 * Task 04-01. Assumed API of './StatusChip' (named export):
 *
 *   <StatusChip status={ReservationStatus} late?: boolean />
 *   - Label: i18n reservations:status.<STATUS> (it: In attesa, In attesa carta, Confermata,
 *     Arrivato, Completata, No-show, Cancellata (both CANCELLED_*), Rifiutata, Scaduta).
 *   - REJECTED and both CANCELLED_* labels are struck through (textDecorationLine
 *     "line-through"); no other status is.
 *   - `late`: also renders the tag reservations:late ("In ritardo") as text.
 *   - Not pressable. Colours only from theme tokens (checked by the lint style rule).
 */
import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { i18n, setLanguage } from "@/i18n";
import type { ReservationStatus } from "@/test/reservationHandlers";

import { renderWithTheme } from "../test/renderWithTheme";
import { StatusChip } from "./StatusChip";

const labelsIt: Record<ReservationStatus, string> = {
  AWAITING_CARD: "In attesa carta",
  PENDING: "In attesa",
  CONFIRMED: "Confermata",
  SEATED: "Arrivato",
  COMPLETED: "Completata",
  NO_SHOW: "No-show",
  REJECTED: "Rifiutata",
  EXPIRED: "Scaduta",
  CANCELLED_BY_GUEST: "Cancellata",
  CANCELLED_BY_RESTAURANT: "Cancellata",
};
const STATUSES = Object.keys(labelsIt) as ReservationStatus[];
const STRUCK: ReservationStatus[] = ["REJECTED", "CANCELLED_BY_GUEST", "CANCELLED_BY_RESTAURANT"];
const decoration = (el: Parameters<typeof StyleSheet.flatten>[0]) =>
  StyleSheet.flatten(el)?.textDecorationLine;

afterEach(async () => {
  jest.restoreAllMocks();
  await setLanguage("it");
});

describe("StatusChip labels", () => {
  it.each(STATUSES)("%s shows its Italian label", async (status) => {
    await renderWithTheme(<StatusChip status={status} />);
    expect(screen.getByText(labelsIt[status])).toBeOnTheScreen();
  });

  it.each(STATUSES)("%s shows its English label", async (status) => {
    await setLanguage("en");
    const key = `reservations:status.${status}`;
    const en = i18n.t(key as never) as string;
    expect(en).not.toBe(key);
    await renderWithTheme(<StatusChip status={status} />);
    expect(screen.getByText(en)).toBeOnTheScreen();
  });

  it("is not pressable", async () => {
    await renderWithTheme(<StatusChip status="CONFIRMED" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("StatusChip strikethrough", () => {
  it.each(STRUCK)("%s label is struck through", async (status) => {
    await renderWithTheme(<StatusChip status={status} />);
    expect(decoration(screen.getByText(labelsIt[status]).props.style)).toBe("line-through");
  });

  it.each(STATUSES.filter((s) => !STRUCK.includes(s)))(
    "%s is not struck through",
    async (status) => {
      await renderWithTheme(<StatusChip status={status} />);
      expect(decoration(screen.getByText(labelsIt[status]).props.style)).not.toBe("line-through");
    },
  );
});

describe("StatusChip late tag", () => {
  it("shows In ritardo as text next to the status when late", async () => {
    await renderWithTheme(<StatusChip status="CONFIRMED" late />);
    expect(screen.getByText("Confermata")).toBeOnTheScreen();
    expect(screen.getByText("In ritardo")).toBeOnTheScreen();
  });

  it("shows no tag by default or with late false", async () => {
    const { rerender } = await renderWithTheme(<StatusChip status="CONFIRMED" />);
    expect(screen.queryByText("In ritardo")).toBeNull();
    await rerender(<StatusChip status="CONFIRMED" late={false} />);
    expect(screen.queryByText("In ritardo")).toBeNull();
  });

  it("translates the tag in English", async () => {
    await setLanguage("en");
    const en = i18n.t("reservations:late" as never) as string;
    expect(en).not.toBe("reservations:late");
    await renderWithTheme(<StatusChip status="CONFIRMED" late />);
    expect(screen.getByText(en)).toBeOnTheScreen();
  });
});

describe("StatusChip schemes", () => {
  it.each(["light", "dark"] as const)("renders every status and the tag in %s", async (scheme) => {
    for (const status of STATUSES) {
      const { unmount } = await renderWithTheme(<StatusChip status={status} late />, scheme);
      expect(screen.getByText(labelsIt[status])).toBeOnTheScreen();
      expect(screen.getByText("In ritardo")).toBeOnTheScreen();
      await unmount();
    }
  });
});

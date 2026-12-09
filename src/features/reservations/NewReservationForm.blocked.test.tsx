/**
 * Task 05b-02 (docs/tasks/05b-fixes-02-why-not-bookable.md AC 1-6): in booking mode, while the
 * submit is disabled the footer says why (`testID="new-reservation-blocked-reason"`).
 *
 * The copy is not dictated: the reason kind is read from the i18n template of
 * `reservations:new.blocked.{noShifts,allPast,areaNotServed,offline}` (interpolations `weekday`,
 * `area`): the shown text must contain every static fragment of that key's template, and the
 * other kinds' fragments must be absent. Link to the button: `accessibilityHint` on native,
 * `aria-describedby` on the web (ADR 008). Slot rules: backend E4-1, E4-2.
 */
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { renderWithSession } from "@/test/renderWithSession";
import {
  areaFixture,
  areaShift,
  outdoorAreaFixture,
  rollingShift,
  tableFixture,
} from "@/test/setupHandlers";
import { installWebDocument } from "@/test/webKeyboard";

import { NewReservationForm } from "./NewReservationForm";

const t = (key: string) => String(i18n.t(key as never));
const globals = globalThis as unknown as Record<string, unknown>;

// Thursday 2026-12-03, 19:10 in Rome.
const NOW = new Date("2026-12-03T18:10:00Z");
const TODAY = "2026-12-03";
const FRIDAY = "2026-12-04";
const SATURDAY = "2026-12-05";

type Kind = "noShifts" | "allPast" | "areaNotServed" | "offline";
const KINDS: Kind[] = ["noShifts", "allPast", "areaNotServed", "offline"];

/** Static pieces of the template of a reason, e.g. "Nessun turno attivo il " and ": scegli ...". */
function fragments(kind: Kind): string[] {
  const template = i18n.getResource("it", "reservations", `new.blocked.${kind}`);
  expect(typeof template).toBe("string");
  return String(template)
    .split(/\{\{\s*\w+\s*\}\}/)
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0);
}
function expectReason(kind: Kind) {
  const reason = screen.getByTestId("new-reservation-blocked-reason");
  expect(reason).toBeOnTheScreen();
  for (const piece of fragments(kind)) expect(reason).toHaveTextContent(piece, { exact: false });
  // No other reason is shown with it.
  for (const other of KINDS.filter((k) => k !== kind)) {
    const own = new Set(fragments(kind));
    const distinct = fragments(other).filter((piece) => !own.has(piece));
    if (distinct.length === 0) continue;
    expect(within(reason).queryByText(distinct[0], { exact: false })).toBeNull();
  }
  return reason;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
  delete globals.document;
  delete globals.window;
  jest.restoreAllMocks();
});

type Props = Partial<React.ComponentProps<typeof NewReservationForm>>;
const render = (props: Props = {}) =>
  renderWithSession(
    <NewReservationForm
      shifts={[rollingShift({ dayOfWeek: 4 }), rollingShift({ dayOfWeek: 5 })]}
      areas={[areaFixture, outdoorAreaFixture]}
      tables={[tableFixture]}
      timezone="Europe/Rome"
      defaultLocale="it"
      onSaved={jest.fn()}
      {...props}
    />,
  );

const submit = (mode: "booking" | "walkIn" = "booking") =>
  screen.getByRole("button", { name: t(`reservations:new.submit.${mode}`) });
const setDate = (iso: string) =>
  fireEvent.changeText(
    within(screen.getByTestId("new-reservation-date")).getByLabelText(
      t("reservations:new.date.label"),
    ),
    iso.replaceAll("-", ""),
  );
const chooseArea = (kind: "any" | "INDOOR" | "OUTDOOR") =>
  fireEvent.press(
    within(screen.getByTestId("new-reservation-area")).getByRole("radio", {
      name: t(`reservations:new.area.${kind}`),
    }),
  );
const chooseWalkIn = () =>
  fireEvent.press(
    within(screen.getByTestId("new-reservation-mode")).getByRole("radio", {
      name: t("reservations:new.mode.walkIn"),
    }),
  );
const reasonNode = () => screen.queryByTestId("new-reservation-blocked-reason");

describe("NewReservationForm blocked reason (task 05b-02)", () => {
  it("AC 1: a weekday with no active shift says so, with the weekday, and the submit is disabled", async () => {
    await render();
    await setDate(SATURDAY);
    const reason = expectReason("noShifts");
    // The weekday is named (the machine zone must not shift it: 2026-12-05 is a Saturday).
    expect(reason).toHaveTextContent(/sabato/i, { exact: false });
    expect(isDisabled(submit())).toBe(true);
  });

  it("AC 1: inactive shifts count as no shift", async () => {
    await render({ shifts: [rollingShift({ dayOfWeek: 6, active: false })] });
    await setDate(SATURDAY);
    expectReason("noShifts");
  });

  it("AC 1: the message is not repeated under the time field", async () => {
    await render();
    await setDate(SATURDAY);
    const [first] = fragments("noShifts");
    expect(screen.getAllByText(first, { exact: false })).toHaveLength(1);
    expect(screen.queryByText(t("reservations:new.time.noneMessage"))).toBeNull();
  });

  it("AC 2: today after the last slot says the hours of today are over", async () => {
    await render({
      shifts: [rollingShift({ dayOfWeek: 4, start: "18:00", lastSeating: "18:30" })],
    });
    await setDate(TODAY);
    expectReason("allPast");
    expect(isDisabled(submit())).toBe(true);
  });

  it("AC 3: an area kind no shift of that day serves names the area", async () => {
    await render({
      shifts: [areaShift(areaFixture.id, { dayOfWeek: 5 })],
    });
    await setDate(FRIDAY);
    expect(reasonNode()).toBeNull();
    await chooseArea("OUTDOOR");
    const reason = expectReason("areaNotServed");
    expect(reason).toHaveTextContent(t("reservations:new.area.OUTDOOR"), { exact: false });
    expect(isDisabled(submit())).toBe(true);

    await chooseArea("any");
    expect(reasonNode()).toBeNull();
    await chooseArea("INDOOR");
    expect(reasonNode()).toBeNull();
  });

  it("AC 4: offline shows the offline reason next to the disabled submit", async () => {
    await render();
    await setDate(FRIDAY);
    expect(reasonNode()).toBeNull();
    await act(async () => onlineManager.setOnline(false));
    await waitFor(() => expectReason("offline"));
    expect(isDisabled(submit())).toBe(true);

    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(reasonNode()).toBeNull());
  });

  it("AC 5: with a slot and online, no reason is shown", async () => {
    await render();
    await setDate(FRIDAY);
    expect(reasonNode()).toBeNull();
  });

  it("AC 5: walk-in never shows a slot reason, even on a day with no shift", async () => {
    await render();
    await setDate(SATURDAY);
    expect(reasonNode()).not.toBeNull();
    await chooseWalkIn();
    expect(reasonNode()).toBeNull();
    expect(isDisabled(submit("walkIn"))).toBe(false);
  });

  it("AC 6 (native): the disabled submit carries the reason as its hint", async () => {
    await render();
    await setDate(SATURDAY);
    const reason = screen.getByTestId("new-reservation-blocked-reason");
    const hint = submit().props.accessibilityHint;
    expect(typeof hint).toBe("string");
    for (const piece of fragments("noShifts")) expect(hint).toContain(piece);
    expect(reason).toBeOnTheScreen();
  });

  it("AC 6: the dialog footer (with Annulla) shows the reason too", async () => {
    await render({ onCancel: jest.fn() });
    await setDate(SATURDAY);
    expectReason("noShifts");
    expect(screen.getByRole("button", { name: t("reservations:new.cancel") })).toBeOnTheScreen();
    expect(isDisabled(submit())).toBe(true);
  });
});

describe("NewReservationForm blocked reason on the web (task 05b-02 AC 6, ADR 008)", () => {
  const idOf = (node: TestInstance): unknown => node.props.id ?? node.props.nativeID;

  it("the submit has aria-describedby naming the element that holds the reason", async () => {
    installWebDocument();
    await render();
    await setDate(SATURDAY);
    const describedBy = submit().props["aria-describedby"];
    expect(typeof describedBy).toBe("string");
    expect(describedBy).not.toBe("");
    const root = screen.getByTestId("new-reservation-form");
    const targets = [root, ...root.queryAll(() => true)].filter(
      (node) => idOf(node) === describedBy,
    );
    expect(targets.length).toBeGreaterThan(0);
    for (const piece of fragments("noShifts")) {
      expect(targets[0]).toHaveTextContent(piece, { exact: false });
    }
  });

  it("without a reason the submit has no aria-describedby", async () => {
    installWebDocument();
    await render();
    await setDate(FRIDAY);
    expect(submit().props["aria-describedby"]).toBeUndefined();
  });
});

/**
 * Task 03-04: OnboardingScreen (docs/tasks/03-setup-04-onboarding.md; chapter 03 Shared
 * conventions; docs/architecture.md, Error handling). Rendered with the real router (stub pages
 * for the targets) so links are checked by where they end up.
 *
 * Contract of `src/features/onboarding/OnboardingScreen.tsx` (named export `OnboardingScreen`, no
 * props; the route `app/(app)/onboarding.tsx` renders it):
 *  - Root `testID="onboarding-screen"`, always rendered (also while loading / on error). A header
 *    (role header) with `onboarding:title`.
 *  - Data: `useOnboarding()`, `usePublish()` (./api); role from `useRole()`; the restaurant name from
 *    `GET /me` `memberships[].restaurantName` of the membership `useRole` picks (no extra
 *    `GET /restaurant` with one membership); the e-mail from `GET /me`.
 *  - Loading: `LoadingState` (progressbar named `common:state.loading`). Error: `ErrorState`
 *    (`common:state.error`, the traceId, button `common:state.retry` refetching). Network error:
 *    `OfflineBanner` (`common:state.offline`).
 *  - Progress text `onboarding:progress` with `{ done, total }` (total 4).
 *  - Four steps in this order, `testID="onboarding-step-<key>"`, key in emailVerified, profile,
 *    hasTable, hasShift. Each shows `onboarding:steps.<key>.title` and a status text,
 *    `onboarding:stepStatus.done` or `onboarding:stepStatus.todo`, from `steps[key]`. The emailVerified
 *    step also shows the e-mail of `GET /me`.
 *  - Each to-do step profile / hasTable / hasShift has an interactive element (role link or button)
 *    named `onboarding:steps.<key>.action` that navigates to `/settings/restaurant`, `/layout`,
 *    `/settings/hours`. They are shown to every role.
 *  - Publish: button named `onboarding:publish.button`, rendered only for OWNER (never while the role
 *    loads), disabled unless `complete`. One `POST /restaurant/publish` per use: disabled while
 *    pending. Success: the checklist is refetched, the button is gone, the always-mounted live region
 *    `testID="onboarding-status"` contains `onboarding:publish.published`, and an element (link or
 *    button) named `onboarding:publish.goToToday` navigates to `/`. A restaurant that is already
 *    published shows the same published state.
 *  - Errors of publish go to ONE alert `testID="onboarding-form-error"` (role alert), cleared on the
 *    next attempt:
 *      422 ONBOARDING_INCOMPLETE: `onboarding:errors.ONBOARDING_INCOMPLETE` plus the title of every
 *        step of the response `missingSteps` (from the 422 body), and the checklist is refetched;
 *      403 EMAIL_NOT_VERIFIED: `onboarding:errors.EMAIL_NOT_VERIFIED` (points to the e-mail step);
 *      403 FORBIDDEN: `ReadOnlyNotice` (`common:state.readOnly`) and `['me']` is invalidated;
 *      5xx / unknown: `common:errors.generic` and the traceId; the button works again (retry);
 *      network error: `OfflineBanner`.
 *  - Non-OWNER: `ReadOnlyNotice` (`common:state.readOnly`) at the top, no publish button.
 *
 * onboarding.json keys (it and en): title, progress, stepStatus.{done,todo}, steps.{emailVerified,
 * profile,hasTable,hasShift}.title, steps.{profile,hasTable,hasShift}.action, publish.{button,
 * published,goToToday}, errors.{ONBOARDING_INCOMPLETE,EMAIL_NOT_VERIFIED}.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { HttpResponse } from "msw";

import { i18n } from "@/i18n";
import { isDisabled } from "@/test/a11y";
import { settle } from "@/test/act";
import { problem } from "@/test/problem";
import { pageStub, renderRoutesWithSession } from "@/test/renderRoutes";
import {
  OTHER_RESTAURANT_ID,
  SETUP_URLS,
  intercept,
  mockSetupApi,
  onboardingCompleteFixture,
  onboardingFixture,
  onboardingPublishedFixture,
  restaurantFixture,
} from "@/test/setupHandlers";
import { setWidth } from "@/test/viewport";

import { OnboardingScreen } from "./OnboardingScreen";

const t = (key: string, options?: Record<string, unknown>) =>
  String(i18n.t(key as never, options as never));

const STEP_KEYS = ["emailVerified", "profile", "hasTable", "hasShift"] as const;
const ME_EMAIL = "owner@example.test";

const routes = {
  index: pageStub("oggi"),
  onboarding: OnboardingScreen,
  "settings/restaurant": pageStub("restaurant"),
  layout: pageStub("sala"),
  "settings/hours": pageStub("hours"),
};

const open = (options: Parameters<typeof renderRoutesWithSession>[2] = {}) =>
  renderRoutesWithSession(routes, "/onboarding", options);

const step = (key: string) => screen.getByTestId(`onboarding-step-${key}`);
const publishButton = () => screen.getByRole("button", { name: t("onboarding:publish.button") });
const queryPublish = () => screen.queryByRole("button", { name: t("onboarding:publish.button") });

/** The step's action may be a link or a button: both are interactive elements with a name. */
const action = (el: ReturnType<typeof step>, name: string) =>
  within(el).queryByRole("link", { name }) ?? within(el).getByRole("button", { name });

const goToToday = () =>
  screen.queryByRole("link", { name: t("onboarding:publish.goToToday") }) ??
  screen.getByRole("button", { name: t("onboarding:publish.goToToday") });

beforeEach(async () => {
  await setWidth(375);
});

describe("OnboardingScreen checklist", () => {
  it("shows the restaurant name, a header and the four steps in order", async () => {
    mockSetupApi();
    await open();
    expect(await screen.findByTestId(`onboarding-step-hasShift`)).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-screen")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: t("onboarding:title") })).toBeOnTheScreen();
    expect(screen.getByText(restaurantFixture.name)).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^onboarding-step-/).map((el) => String(el.props.testID))).toEqual(
      STEP_KEYS.map((k) => `onboarding-step-${k}`),
    );
    for (const key of STEP_KEYS) {
      expect(step(key)).toHaveTextContent(t(`onboarding:steps.${key}.title`), { exact: false });
    }
  });

  it("marks each step done or to do from `steps`, and counts the done ones", async () => {
    mockSetupApi({
      onboarding: {
        ...onboardingFixture,
        steps: { emailVerified: true, profile: false, hasTable: true, hasShift: false },
        missingSteps: ["profile", "hasShift"],
      },
    });
    await open();
    await screen.findByTestId("onboarding-step-profile");
    const done = t("onboarding:stepStatus.done");
    const todo = t("onboarding:stepStatus.todo");
    expect(within(step("emailVerified")).getByText(done)).toBeOnTheScreen();
    expect(within(step("profile")).getByText(todo)).toBeOnTheScreen();
    expect(within(step("hasTable")).getByText(done)).toBeOnTheScreen();
    expect(within(step("hasShift")).getByText(todo)).toBeOnTheScreen();
    expect(within(step("profile")).queryByText(done)).toBeNull();
    expect(within(step("hasTable")).queryByText(todo)).toBeNull();
    expect(screen.getByText(t("onboarding:progress", { done: 2, total: 4 }))).toBeOnTheScreen();
  });

  it("counts none and all", async () => {
    mockSetupApi({
      onboarding: {
        ...onboardingFixture,
        steps: { emailVerified: false, profile: false, hasTable: false, hasShift: false },
        missingSteps: ["emailVerified", "profile", "hasTable", "hasShift"],
      },
    });
    await open();
    expect(
      await screen.findByText(t("onboarding:progress", { done: 0, total: 4 })),
    ).toBeOnTheScreen();
  });

  it("shows the e-mail of the account in the e-mail step", async () => {
    mockSetupApi();
    await open();
    await screen.findByTestId("onboarding-step-emailVerified");
    await waitFor(() =>
      expect(step("emailVerified")).toHaveTextContent(ME_EMAIL, { exact: false }),
    );
  });

  it("takes the restaurant name from the membership of the restaurant in use (several memberships)", async () => {
    const api = mockSetupApi({
      restaurant: { ...restaurantFixture, id: OTHER_RESTAURANT_ID },
    });
    await open({ roles: ["OWNER", "MANAGER"] });
    expect(await screen.findByText("Other 1")).toBeOnTheScreen();
    expect(screen.queryByText(restaurantFixture.name)).toBeNull();
    // The second membership is a MANAGER: read-only.
    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    expect(queryPublish()).toBeNull();
    expect(api.requestsTo("GET", "/restaurant")).toHaveLength(1);
  });

  it("does not request GET /restaurant with a single membership", async () => {
    const api = mockSetupApi();
    await open();
    await screen.findByTestId("onboarding-step-hasShift");
    await settle(20);
    expect(api.requestsTo("GET", "/restaurant")).toHaveLength(0);
  });

  it.each([
    ["profile", "Page restaurant", "/settings/restaurant"],
    ["hasTable", "Page sala", "/layout"],
    ["hasShift", "Page hours", "/settings/hours"],
  ] as const)("the to-do step %s links to %s", async (key, page, path) => {
    mockSetupApi({
      onboarding: {
        ...onboardingFixture,
        steps: { emailVerified: true, profile: false, hasTable: false, hasShift: false },
        missingSteps: ["profile", "hasTable", "hasShift"],
      },
    });
    const { router } = await open();
    await screen.findByTestId(`onboarding-step-${key}`);
    await fireEvent.press(action(step(key), t(`onboarding:steps.${key}.action`)));
    expect(await screen.findByText(page)).toBeOnTheScreen();
    expect(router.getPathname()).toBe(path);
  });
});

describe("OnboardingScreen states", () => {
  it("shows the loading state until the checklist arrives", async () => {
    mockSetupApi();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    intercept("get", SETUP_URLS.onboarding, async () => {
      await gate;
      return undefined;
    });
    await open();
    expect(screen.getByTestId("onboarding-screen")).toBeOnTheScreen();
    expect(
      await screen.findByRole("progressbar", { name: t("common:state.loading") }),
    ).toBeOnTheScreen();
    expect(queryPublish()).toBeNull();
    release();
    await screen.findByTestId("onboarding-step-hasShift");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the error state with the trace id and retries", async () => {
    mockSetupApi();
    const calls = intercept("get", SETUP_URLS.onboarding, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-onb-1" }) : undefined,
    );
    await open();
    expect(await screen.findByText(t("common:state.error"))).toBeOnTheScreen();
    expect(screen.getByText(/trace-onb-1/)).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-step-profile")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: t("common:state.retry") }));
    await screen.findByTestId("onboarding-step-profile");
    expect(calls.n).toBe(2);
    expect(screen.queryByText(t("common:state.error"))).toBeNull();
  });

  it("shows the offline banner on a network error", async () => {
    mockSetupApi();
    intercept("get", SETUP_URLS.onboarding, () => HttpResponse.error());
    await open();
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-step-profile")).toBeNull();
  });
});

describe("OnboardingScreen publish button", () => {
  it("is shown to the OWNER but disabled while the checklist is incomplete", async () => {
    mockSetupApi();
    await open();
    await screen.findByTestId("onboarding-step-hasShift");
    expect(
      isDisabled(await screen.findByRole("button", { name: t("onboarding:publish.button") })),
    ).toBe(true);
  });

  it("is enabled for the OWNER when the checklist is complete", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    await open();
    const button = await screen.findByRole("button", { name: t("onboarding:publish.button") });
    expect(isDisabled(button)).toBe(false);
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
  });

  it.each(["MANAGER", "STAFF"] as const)(
    "%s: no publish button, the notice, and the step links stay visible",
    async (role) => {
      mockSetupApi({
        onboarding: {
          ...onboardingCompleteFixture,
          complete: false,
          steps: { emailVerified: true, profile: false, hasTable: false, hasShift: false },
          missingSteps: ["profile", "hasTable", "hasShift"],
        },
      });
      await open({ roles: role });
      await screen.findByTestId("onboarding-step-profile");
      await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
      expect(queryPublish()).toBeNull();
      for (const key of ["profile", "hasTable", "hasShift"] as const) {
        expect(action(step(key), t(`onboarding:steps.${key}.action`))).toBeOnTheScreen();
      }
    },
  );

  it("is not offered while the role is still loading", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    let release: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await open({ roles: "OWNER", meGate });
    await screen.findByTestId("onboarding-step-hasShift");
    await settle(20);
    expect(queryPublish()).toBeNull();
    release();
    expect(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    ).toBeOnTheScreen();
  });
});

describe("OnboardingScreen publishing", () => {
  it("publishes once, shows the published state and links to Oggi", async () => {
    const api = mockSetupApi({ onboarding: onboardingCompleteFixture });
    const { router } = await open();
    expect(screen.getByTestId("onboarding-status")).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-status")).not.toHaveTextContent(
      t("onboarding:publish.published"),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-status")).toHaveTextContent(
        t("onboarding:publish.published"),
      ),
    );
    expect(api.requestsTo("POST", "/restaurant/publish")).toHaveLength(1);
    // The checklist was invalidated and read again.
    await waitFor(() =>
      expect(api.requestsTo("GET", "/restaurant/onboarding").length).toBeGreaterThanOrEqual(2),
    );
    expect(queryPublish()).toBeNull();
    expect(screen.queryByTestId("onboarding-form-error")).toBeNull();

    await fireEvent.press(goToToday());
    expect(await screen.findByText("Page oggi")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/");
  });

  it("an already published restaurant shows the published state, no button, a link to Oggi", async () => {
    mockSetupApi({ onboarding: onboardingPublishedFixture });
    await open();
    await screen.findByTestId("onboarding-step-hasShift");
    expect(screen.getByTestId("onboarding-status")).toHaveTextContent(
      t("onboarding:publish.published"),
    );
    expect(queryPublish()).toBeNull();
    expect(goToToday()).toBeOnTheScreen();
  });

  it("sends one request for a double press and keeps the button disabled while pending", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = intercept("post", SETUP_URLS.publish, async () => {
      await gate;
      return undefined;
    });
    await open();
    const button = await screen.findByRole("button", { name: t("onboarding:publish.button") });
    await fireEvent.press(button);
    await waitFor(() => expect(calls.n).toBe(1));
    await waitFor(() =>
      expect(isDisabled(screen.getByRole("button", { name: t("onboarding:publish.button") }))).toBe(
        true,
      ),
    );
    await fireEvent.press(screen.getByRole("button", { name: t("onboarding:publish.button") }));
    await settle(20);
    expect(calls.n).toBe(1);
    release();
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-status")).toHaveTextContent(
        t("onboarding:publish.published"),
      ),
    );
    expect(calls.n).toBe(1);
  });

  it("422 ONBOARDING_INCOMPLETE lists the missing steps by name and refetches the checklist", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    intercept("post", SETUP_URLS.publish, () =>
      problem(422, "ONBOARDING_INCOMPLETE", { missingSteps: ["hasShift"] }),
    );
    const getCalls = intercept("get", SETUP_URLS.onboarding, ({ n }) =>
      n >= 2
        ? HttpResponse.json({
            ...onboardingCompleteFixture,
            complete: false,
            steps: { ...onboardingCompleteFixture.steps, hasShift: false },
            missingSteps: ["hasShift"],
          })
        : undefined,
    );
    await open();
    await fireEvent.press(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    );
    const alert = await screen.findByTestId("onboarding-form-error");
    expect(alert).toHaveTextContent(t("onboarding:errors.ONBOARDING_INCOMPLETE"), { exact: false });
    expect(alert).toHaveTextContent(t("onboarding:steps.hasShift.title"), { exact: false });
    expect(alert).not.toHaveTextContent(t("onboarding:steps.hasTable.title"), { exact: false });
    expect(screen.getByRole("alert")).toBe(alert);
    // The checklist was read again and now shows the missing step; publish is disabled.
    await waitFor(() => expect(getCalls.n).toBeGreaterThanOrEqual(2));
    await waitFor(() =>
      expect(within(step("hasShift")).getByText(t("onboarding:stepStatus.todo"))).toBeOnTheScreen(),
    );
    expect(isDisabled(publishButton())).toBe(true);
    expect(screen.getByTestId("onboarding-status")).not.toHaveTextContent(
      t("onboarding:publish.published"),
    );
  });

  it("403 FORBIDDEN shows the read-only notice and reads /me again", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    intercept("post", SETUP_URLS.publish, () => problem(403, "FORBIDDEN"));
    const { meCalls } = await open();
    await screen.findByRole("button", { name: t("onboarding:publish.button") });
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(meCalls.n).toBe(1);
    await fireEvent.press(publishButton());
    await waitFor(() => expect(screen.getByText(t("common:state.readOnly"))).toBeOnTheScreen());
    await waitFor(() => expect(meCalls.n).toBeGreaterThanOrEqual(2));
  });

  it("403 EMAIL_NOT_VERIFIED points to the e-mail step", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    intercept("post", SETUP_URLS.publish, () => problem(403, "EMAIL_NOT_VERIFIED"));
    await open();
    await fireEvent.press(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    );
    const alert = await screen.findByTestId("onboarding-form-error");
    expect(alert).toHaveTextContent(t("onboarding:errors.EMAIL_NOT_VERIFIED"), { exact: false });
    expect(screen.queryByText(t("common:state.readOnly"))).toBeNull();
    expect(step("emailVerified")).toBeOnTheScreen();
  });

  it("a 5xx shows an alert with the trace id, and the user can try again", async () => {
    const api = mockSetupApi({ onboarding: onboardingCompleteFixture });
    intercept("post", SETUP_URLS.publish, ({ n }) =>
      n === 1 ? problem(500, "INTERNAL_ERROR", { traceId: "trace-pub-1" }) : undefined,
    );
    await open();
    await fireEvent.press(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    );
    const alert = await screen.findByTestId("onboarding-form-error");
    expect(alert).toHaveTextContent(t("common:errors.generic"), { exact: false });
    expect(alert).toHaveTextContent("trace-pub-1", { exact: false });
    expect(isDisabled(publishButton())).toBe(false);

    await fireEvent.press(publishButton());
    await waitFor(() =>
      expect(screen.getByTestId("onboarding-status")).toHaveTextContent(
        t("onboarding:publish.published"),
      ),
    );
    expect(screen.queryByTestId("onboarding-form-error")).toBeNull();
    expect(api.requestsTo("POST", "/restaurant/publish")).toHaveLength(1);
  });

  it("a network error on publish shows the offline banner", async () => {
    mockSetupApi({ onboarding: onboardingCompleteFixture });
    intercept("post", SETUP_URLS.publish, () => HttpResponse.error());
    await open();
    await fireEvent.press(
      await screen.findByRole("button", { name: t("onboarding:publish.button") }),
    );
    expect(await screen.findByText(t("common:state.offline"))).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-status")).not.toHaveTextContent(
      t("onboarding:publish.published"),
    );
  });
});

/**
 * Task 02-04: Playwright fixtures. Import `test` and `expect` from here instead of
 * "@playwright/test" in specs that need the API.
 *
 *  - `api` (automatic): installs the mock API (./mockApi) on the test's context before the test
 *    runs, and after it fails the test if the app called an endpoint the mock does not know
 *    (`api.unhandled`), reached another origin (`api.externalRequests`) or broke the contract (`api.violations`).
 *  - `signedIn` (option, default true): the context starts with a valid refresh cookie, so the
 *    silent refresh at load succeeds. `test.use({ signedIn: false })` gives a signed-out user.
 *  - `published` (option, default true): `published` of `GET /restaurant/onboarding`, see mockApi.
 *    `test.use({ published: false })` gives an unpublished restaurant (redirect to /onboarding).
 *  - `dashboard` (option, default undefined): `dashboard` option of the mock, i.e. the groups
 *    `GET /dashboard/today` serves, see mockApi. `test.use({ dashboard: { shifts: [...] } })`.
 *  - `reservations` (option, default undefined): `reservations` option of the mock, the items
 *    `GET /reservations?q=` searches (default: those of the dashboard shifts), see mockApi.
 *  - `floor` (option, default undefined): `floor` option of the mock, the areas and tables
 *    `GET /areas` and `GET /tables` serve, see mockApi. `test.use({ floor: { areas: [MOCK_AREA],
 *    tables: [MOCK_TABLE] } })`.
 *  - `shifts` (option, default undefined): `shifts` option of the mock, the shifts `GET /shifts`
 *    serves (default one ROLLING dinner every day), see mockApi.
 *  - `createRefusals` (option, default undefined): `createRefusals` option of the mock, the refusals
 *    (`409` / `422`) `POST /reservations` answers one request at a time, see mockApi.
 *  - `shiftOverlapDays` (option, default undefined): days of the week `POST /shifts` refuses with
 *    `409 SHIFT_OVERLAP`, see mockApi. `test.use({ shiftOverlapDays: [2] })`.
 */
import { expect, test as base } from "@playwright/test";

import { installMockApi, type MockApi, type MockApiOptions } from "./mockApi";

type Fixtures = {
  api: MockApi;
  signedIn: boolean;
  published: boolean;
  dashboard: MockApiOptions["dashboard"];
  shifts: MockApiOptions["shifts"];
  shiftOverlapDays: MockApiOptions["shiftOverlapDays"];
  createRefusals: MockApiOptions["createRefusals"];
  reservations: MockApiOptions["reservations"];
  floor: MockApiOptions["floor"];
};

export const test = base.extend<Fixtures>({
  signedIn: [true, { option: true }],
  published: [true, { option: true }],
  dashboard: [undefined, { option: true }],
  shifts: [undefined, { option: true }],
  shiftOverlapDays: [undefined, { option: true }],
  createRefusals: [undefined, { option: true }],
  reservations: [undefined, { option: true }],
  floor: [undefined, { option: true }],
  api: [
    async (
      {
        context,
        signedIn,
        published,
        dashboard,
        shifts,
        shiftOverlapDays,
        createRefusals,
        reservations,
        floor,
        browserName,
      },
      use,
    ) => {
      // WebKit never sends Secure cookies to http://localhost (production is https): see mockApi.
      const api = await installMockApi(context, {
        signedIn,
        published,
        dashboard,
        shifts,
        shiftOverlapDays,
        createRefusals,
        reservations,
        floor,
        secureCookie: browserName !== "webkit",
        cookieFromJar: browserName === "webkit",
      });
      await use(api);
      expect(api.unhandled, "API requests the mock does not handle").toEqual([]);
      expect(
        api.externalRequests,
        "requests to origins other than the app and the API (aborted)",
      ).toEqual([]);
      expect(api.violations, "API contract violations by the app").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

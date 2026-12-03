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
 */
import { expect, test as base } from "@playwright/test";

import { installMockApi, type MockApi } from "./mockApi";

type Fixtures = { api: MockApi; signedIn: boolean; published: boolean };

export const test = base.extend<Fixtures>({
  signedIn: [true, { option: true }],
  published: [true, { option: true }],
  api: [
    async ({ context, signedIn, published, browserName }, use) => {
      // WebKit never sends Secure cookies to http://localhost (production is https): see mockApi.
      const api = await installMockApi(context, {
        signedIn,
        published,
        secureCookie: browserName !== "webkit",
        cookieFromJar: browserName === "webkit",
      });
      await use(api);
      expect(api.unhandled, "API requests the mock does not handle").toEqual(
        [],
      );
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

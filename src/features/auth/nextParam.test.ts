/**
 * Task 02-04: `src/features/auth/nextParam.ts` (pure functions, no React).
 *
 * Contract:
 *  - `buildLoginHref(pathname: string, search: string, reason?: ClearReason | null): string`
 *      * `pathname` is the current route path ("/settings/rules"); `search` is the raw query
 *        string WITH the leading "?" ("?x=1") or "" when there is none.
 *      * Returns `/login?next=<encodeURIComponent(pathname + search)>`, e.g.
 *        `/login?next=%2Fsettings%2Frules%3Fx%3D1`.
 *      * `reason` is the sign-out reason from the session. `expired` and `reused` both append
 *        `&reason=expired` (Login says "Sessione scaduta"). `remote`, `null` and undefined
 *        append nothing. `logout` returns plain `/login` (no next, no reason).
 *  - `safeNext` also returns "/" for the auth routes `/login`, `/register`, `/verify-email` (with
 *    or without search, hash or trailing slash): sending a signed-in user there would loop.
 *  - `safeNext(value: string | string[] | null | undefined): string`
 *      * Accepts only a same-app relative path: a string starting with exactly one "/" and
 *        not followed by another "/" or a backslash, with no control characters anywhere and no
 *        whitespace in the path (browsers strip tab/newline, which turns "/\t/evil" into
 *        "//evil"). Search and hash may contain spaces.
 *        Percent-encoded slashes/backslashes right after the first "/" are rejected too.
 *      * Path, search and hash are kept untouched.
 *      * Everything else (missing, empty, array, absolute URL, other scheme, protocol-relative,
 *        backslash, no leading slash) falls back to "/".
 */
import { buildLoginHref, safeNext } from "./nextParam";

describe("buildLoginHref", () => {
  it("encodes the path and the search into next", () => {
    expect(buildLoginHref("/settings/rules", "?x=1")).toBe(
      "/login?next=%2Fsettings%2Frules%3Fx%3D1",
    );
  });

  it("works without a search string", () => {
    expect(buildLoginHref("/layout", "")).toBe("/login?next=%2Flayout");
  });

  it("keeps several search params intact (they are encoded inside next)", () => {
    expect(buildLoginHref("/reservations/new", "?date=2026-12-03&size=4")).toBe(
      "/login?next=%2Freservations%2Fnew%3Fdate%3D2026-12-03%26size%3D4",
    );
  });

  it.each(["expired", "reused"] as const)(
    "reason %s adds reason=expired",
    (reason) => {
      expect(buildLoginHref("/settings/rules", "?x=1", reason)).toBe(
        "/login?next=%2Fsettings%2Frules%3Fx%3D1&reason=expired",
      );
    },
  );

  it("reason logout gives plain /login: no next, no reason", () => {
    expect(buildLoginHref("/layout", "?x=1", "logout")).toBe("/login");
  });

  it.each([undefined, null, "remote"] as const)(
    "reason %s keeps next and adds no reason param",
    (reason) => {
      expect(buildLoginHref("/layout", "", reason)).toBe(
        "/login?next=%2Flayout",
      );
    },
  );

  it("round-trips through safeNext", () => {
    const href = buildLoginHref("/settings/rules", "?x=1&y=a b");
    const next = new URL(href, "http://app.test").searchParams.get("next");
    expect(safeNext(next)).toBe("/settings/rules?x=1&y=a b");
  });
});

describe("safeNext", () => {
  it.each([
    "/",
    "/calendar",
    "/settings/rules",
    "/settings/rules?x=1",
    "/reservations/K7M2QX?tab=notes#top",
    "/layout?a=//b",
  ])("keeps the same-app path %s", (value) => {
    expect(safeNext(value)).toBe(value);
  });

  it.each(["/calendar?q=a b", "/calendar#a b", "/calendar?q=a b#c d"])(
    "keeps spaces in the search or hash: %s",
    (value) => {
      expect(safeNext(value)).toBe(value);
    },
  );

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["empty string", ""],
    ["array", ["/calendar"]],
    ["empty array", []],
  ])("falls back to / for %s", (_name, value) => {
    expect(safeNext(value as string | string[] | null | undefined)).toBe("/");
  });

  it.each([
    ["protocol-relative", "//evil.example"],
    ["protocol-relative with path", "//evil.example/calendar"],
    ["only slashes", "//"],
    ["http", "http://evil.example"],
    ["https", "https://evil.example/calendar"],
    ["uppercase scheme", "HTTPS://evil.example"],
    ["http without slashes", "http:evil.example"],
    ["javascript", "javascript:alert(1)"],
    ["uppercase javascript", "JavaScript:alert(1)"],
    ["data", "data:text/html,<script>alert(1)</script>"],
    ["no leading slash", "calendar"],
    ["host without scheme", "evil.example/calendar"],
    ["backslash host", "\\\\evil.example"],
    ["slash then backslash", "/\\evil.example"],
    ["backslash in the middle", "/calendar\\..\\x"],
    ["slash backslash slash", "/\\/evil.example"],
    ["leading space", " //evil.example"],
    ["leading space before path", " /calendar"],
    ["tab between slashes", "/\t/evil.example"],
    ["newline between slashes", "/\n/evil.example"],
    ["carriage return between slashes", "/\r/evil.example"],
    ["encoded slashes without leading slash", "%2F%2Fevil.example"],
    ["encoded second slash", "/%2Fevil.example"],
    ["encoded second slash lowercase", "/%2fevil.example"],
    ["encoded backslash", "/%5Cevil.example"],
    ["encoded backslash lowercase", "/%5cevil.example"],
    ["encoded tab between slashes", "/%09/evil.example"],
    ["encoded newline then slash", "/%0a/evil.example"],
    ["encoded colon scheme", "javascript%3Aalert(1)"],
    ["login (redirect loop)", "/login"],
    ["login with search", "/login?next=/calendar"],
    ["login with hash", "/login#x"],
    ["login with trailing slash", "/login/"],
    ["register", "/register"],
    ["register with search", "/register?a=1"],
    ["verify-email", "/verify-email"],
    ["verify-email with search", "/verify-email?token=abc"],
  ])("rejects %s", (_name, value) => {
    expect(safeNext(value)).toBe("/");
  });
});

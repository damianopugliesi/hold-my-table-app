import type { ClearReason } from "./tokenStore";

const AUTH_ROUTES = ["/login", "/register", "/verify-email"];
// Control characters (browsers strip some, turning "/\t/x" into "//x") and backslashes.
const FORBIDDEN_CHARS = /[\u0000-\u001f\u007f-\u009f\\]/;
// Percent-encoded slash, backslash, tab, newline or carriage return right after the first "/".
const ENCODED_AFTER_SLASH = /^\/%(2f|5c|09|0a|0d)/i;

/**
 * Login href for a signed-out user. `logout` is an explicit sign-out: plain `/login`.
 * `expired` and `reused` add `reason=expired` so Login can say the session has ended.
 */
export function buildLoginHref(
  pathname: string,
  search: string,
  reason?: ClearReason | null,
): string {
  if (reason === "logout") return "/login";
  const base = `/login?next=${encodeURIComponent(pathname + search)}`;
  return reason === "expired" || reason === "reused" ? `${base}&reason=expired` : base;
}

/** A same-app relative path from the `next` query param, or `/` when it is not safe. */
export function safeNext(value: string | string[] | null | undefined): string {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  if (FORBIDDEN_CHARS.test(value) || ENCODED_AFTER_SLASH.test(value)) return "/";
  const [pathPart] = value.split(/[?#]/, 1);
  if (/\s/.test(pathPart)) return "/";
  const path = pathPart.replace(/\/+$/, "");
  if (AUTH_ROUTES.includes(path)) return "/";
  return value;
}

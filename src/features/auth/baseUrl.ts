/**
 * Base URL rule (docs/architecture.md, Infrastructure):
 * EXPO_PUBLIC_API_BASE_URL, else http://localhost:8080 in dev, else the page origin.
 *
 * The variable MUST be read as the literal `process.env.EXPO_PUBLIC_API_BASE_URL`: Expo inlines
 * it at build time and dynamic access does not work. It must NOT be set for the production
 * web export, otherwise it would silently override the same-origin rule.
 *
 * Lives in its own module so that `refresh.ts` can build its client without importing
 * `apiClient.ts` (which imports the middleware, which imports `refresh.ts`).
 */
export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (__DEV__) return "http://localhost:8080";
  // Native has no window.location (out of v1 scope): do not crash on import.
  return typeof window !== "undefined" ? window.location.origin : "";
}

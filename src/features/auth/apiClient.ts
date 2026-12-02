import createClient from 'openapi-fetch';

import type { paths } from '@/api/schema';

/**
 * Base URL rule (docs/architecture.md, Infrastructure):
 * EXPO_PUBLIC_API_BASE_URL, else http://localhost:8080 in dev, else the page origin.
 *
 * The variable MUST be read as the literal `process.env.EXPO_PUBLIC_API_BASE_URL`: Expo inlines
 * it at build time and dynamic access does not work. It must NOT be set for the production
 * web export, otherwise it would silently override the same-origin rule.
 */
export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (__DEV__) return 'http://localhost:8080';
  // Native has no window.location (out of v1 scope): do not crash on import.
  return typeof window !== 'undefined' ? window.location.origin : '';
}

/**
 * Web API client. Extension point: chapter 02 adds the auth middleware with
 * `apiClient.use(...)`. No Authorization header and no token handling here.
 */
export const apiClient = createClient<paths>({
  baseUrl: getApiBaseUrl(),
  headers: { 'X-Client': 'web' },
  credentials: 'include',
  // Resolve fetch per request, not at import time: keeps the client interceptable (MSW patches
  // globalThis.fetch after import) and is the one place a fetch wrapper can be added later.
  fetch: (request) => globalThis.fetch(request),
});

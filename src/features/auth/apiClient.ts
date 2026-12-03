import createClient from "openapi-fetch";

import type { paths } from "@/api/schema";

import { authMiddleware } from "./authMiddleware";
import { getApiBaseUrl } from "./baseUrl";

export { getApiBaseUrl };

/**
 * Web API client. Authorization and refresh-and-retry live in `authMiddleware` (ADR 003): the
 * fetch wrapper below stays behaviour-free.
 */
export const apiClient = createClient<paths>({
  baseUrl: getApiBaseUrl(),
  headers: { "X-Client": "web" },
  credentials: "include",
  // Resolve fetch per request, not at import time: keeps the client interceptable (MSW patches
  // globalThis.fetch after import) and is the one place a fetch wrapper can be added later.
  fetch: (request) => globalThis.fetch(request),
});

apiClient.use(authMiddleware);

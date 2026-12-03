import { createOpenApiHttp } from "openapi-msw";

import type { paths } from "@/api/schema";

// Typed MSW handler factory: `http.get('/api/v1/...', resolver)` is checked against the contract.
export const http = createOpenApiHttp<paths>({ baseUrl: "http://localhost:8080" });

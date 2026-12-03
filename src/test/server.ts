import { setupServer } from "msw/node";

// Shared MSW server. Handlers are typed with `createOpenApiHttp<paths>()` from `openapi-msw`
// (see src/test/http.ts) and added per test with `server.use(...)`.
export const server = setupServer();

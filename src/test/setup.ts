import { server } from "./server";

// jest-expo stubs the network globals; restore the Node ones so MSW can intercept requests
// (see src/test/environment.js).
const nodeNetwork = (globalThis as unknown as { __nodeNetwork: Record<string, unknown> })
  .__nodeNetwork;
for (const [name, value] of Object.entries(nodeNetwork)) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

// Fail on requests without a handler: tests must declare the network they use.
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

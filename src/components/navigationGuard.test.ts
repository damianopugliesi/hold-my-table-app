/**
 * Task 05-09. Assumed API of './navigationGuard' (named exports):
 *
 *   type NavigationGuard = (route: string, proceed: () => void) => void;
 *   registerNavigationGuard(guard: NavigationGuard): () => void   // returns `unregister`
 *   requestNavigation(route: string, go: () => void): void
 *
 * With no guard `go` runs at once. With a guard it receives the route and a `proceed` callback;
 * `go` runs only when `proceed` is called. One guard at a time: the last registered wins;
 * unregistering a guard that is not current does nothing.
 */
import { registerNavigationGuard, requestNavigation } from "./navigationGuard";

const cleanups: (() => void)[] = [];
const register = (guard: Parameters<typeof registerNavigationGuard>[0]) => {
  const unregister = registerNavigationGuard(guard);
  cleanups.push(unregister);
  return unregister;
};
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

describe("navigationGuard", () => {
  it("runs go at once when no guard is registered", () => {
    const go = jest.fn();
    requestNavigation("/layout", go);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("hands the route and a proceed callback to the guard and does not run go yet", () => {
    const guard = jest.fn();
    register(guard);
    const go = jest.fn();
    requestNavigation("/layout", go);
    expect(guard).toHaveBeenCalledTimes(1);
    expect(guard).toHaveBeenCalledWith("/layout", expect.any(Function));
    expect(go).not.toHaveBeenCalled();
  });

  it("runs go when the guard calls proceed, and only then", () => {
    let proceed: () => void = () => {};
    register((_route, p) => {
      proceed = p;
    });
    const go = jest.fn();
    requestNavigation("/", go);
    expect(go).not.toHaveBeenCalled();
    proceed();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("never runs go when the guard does not proceed", () => {
    register(jest.fn());
    const go = jest.fn();
    requestNavigation("/", go);
    requestNavigation("/layout", go);
    expect(go).not.toHaveBeenCalled();
  });

  it("the last registered guard wins", () => {
    const first = jest.fn();
    const second = jest.fn();
    register(first);
    register(second);
    requestNavigation("/", jest.fn());
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("unregistering a guard that is not current does nothing", () => {
    const first = jest.fn();
    const second = jest.fn();
    const unregisterFirst = register(first);
    register(second);
    unregisterFirst();
    requestNavigation("/", jest.fn());
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("after unregister navigation is free", () => {
    const unregister = register(jest.fn());
    unregister();
    const go = jest.fn();
    requestNavigation("/", go);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("unregistering twice is harmless", () => {
    const first = jest.fn();
    const unregisterFirst = register(first);
    unregisterFirst();
    register(jest.fn());
    unregisterFirst();
    const go = jest.fn();
    requestNavigation("/", go);
    expect(go).not.toHaveBeenCalled();
  });
});

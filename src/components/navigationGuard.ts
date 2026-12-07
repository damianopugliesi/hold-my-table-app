/**
 * Navigation guard registry. The app shell (tab bar, sidebar) asks `requestNavigation` before it
 * changes route; a screen with unsaved work registers a guard and decides when to `proceed`.
 * One guard at a time: the last registered wins.
 */
export type NavigationGuard = (route: string, proceed: () => void) => void;

let current: NavigationGuard | null = null;

/** Registers `guard` and returns its unregister function (a no-op unless it is still current). */
export function registerNavigationGuard(guard: NavigationGuard): () => void {
  current = guard;
  return () => {
    if (current === guard) current = null;
  };
}

/** Runs `go` at once, or hands it to the registered guard as `proceed`. */
export function requestNavigation(route: string, go: () => void): void {
  if (current === null) go();
  else current(route, go);
}

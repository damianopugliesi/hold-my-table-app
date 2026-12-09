# Testing traps

Traps found in this project with RNTL 14, jest-expo, expo-router, MSW and TanStack Query.
test-engineer reads this file before writing tests; frontend-dev reads it before reporting a
test as wrong. Add a trap here when a chapter retrospective finds one, not to the agent files.

## Rendering and queries

- `renderWithTheme` and `renderWithSession` pass their providers through RNTL's `wrapper`, so `rerender` keeps them.
- `getByRole` returns the host element: it has no `onPress`.
- RNTL 14 host elements are `TestInstance` from `test-renderer` (`react-test-renderer` is not installed): search a subtree with `queryAll(predicate)`, there is no `findAll`; type with `import type { TestInstance } from "test-renderer"` (task 05-03).
- Find layout containers and groups (radiogroup, list) by testID, interactive elements by
  role. A role query on a group forces `accessible` on it, which merges its children into one
  element on iOS and Android (chapter 03, task 03).
- `toHaveTextContent("…")` matches the whole text exactly: on a container with several texts
  use `{ exact: false }` or query the single text (chapter 03, tasks 04 and 06).
- An open modal `FormSheet` hides the screen behind it from queries: query inside
  `within(getByTestId('form-sheet'))`, or assert the screen after the sheet closes
  (chapter 03, tasks 06 and 07).

## Async and act

- Await `act`, `fireEvent` and `unmount`.
- No `Promise.all` of presses with delayed responses (overlapping `act`): prove a same-tick
  guard on a hook or `onSubmitEditing`, and the disabled state on the button (chapter 02b).

## Timers and leaks

- React Query keeps a gc timer after unmount; mutations have their own 5-minute `gcTime`.
  A `QueryClient` built in a test sets `mutations: { retry: false, gcTime: Infinity }`, or
  uses the helpers in `src/test/`. `npm test` fails when a worker does not exit (chapter 03,
  task 11).
- `renderRouter` turns fake timers on, `renderWithSession` does not: a test that calls
  `jest.advanceTimersByTime` under `renderWithSession` sets
  `jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] })` in its
  `beforeEach` and `jest.useRealTimers()` in `afterEach` (task 05b-06).
- No dynamic `await import(...)` in tests: Jest here runs without `--experimental-vm-modules`
  and throws; import statically (task 05b-07).

## Network (MSW)

- MSW handlers do not see request credentials or mode: read them from the client instead.
- Every field you expect in a recorded request body must exist in that request's schema in
  `docs/api-contract/openapi.yaml` (`Patch*Request` often has fewer fields than the create
  request). Read bodies only from helpers that record them (`intercept` needs
  `{ record: true }`) (chapter 03, tasks 06 and 07).

## Routes

- Route tests need the refresh and `/me` handlers (`src/test/sessionHandlers.ts`); signed-in
  routes also need the onboarding checklist (`mockMe()` answers it).
- react-native-web 0.21 ignores `accessibilityState`: for states a screen reader must hear on the web
  (checked, selected, disabled) pass `aria-*` props as well, and assert them in Playwright (`toHaveAttribute`).
- Never assert the machine time zone (e.g. `getTimezoneOffset()`): developers and CI differ. Pick instants whose answer differs between the restaurant zone and UTC, and run the file with `TZ=UTC` as well. `npm test` and `npm run e2e` already run in `America/New_York` (neither UTC nor Europe/Rome), see Infrastructure in architecture.md (task 04-14).
- A testID must not be a prefix of another testID (`today-row-<id>` vs `today-row-<id>-action-slot`): selectors by prefix (`^=`, `/^.../`) must exclude the longer ids, or they count elements twice (task 04-10c).
- Playwright `test.use({ option: [a, b] })` on an array option whose second item is an object is read as a `[value, options]` fixture tuple: wrap it, `option: [value, { scope: "test" }]` (task 05-04, `shifts` in `e2e/newReservation.spec.ts`).
- A screen kept mounted behind a transparent modal route (e.g. Oggi behind the new-reservation form) is not proof that the modal route closed: before reloading or navigating, also wait for the URL and for the modal's own testID to be hidden.
- Role names match by substring unless `exact: true`: a short name such as "Esci" also matches
  a later "Esci da tutti i dispositivi". Use `exact: true` for names that are a prefix of
  another on the same screen (task 05b-05).
- Never `test.skip` / `test.fixme` in e2e: `scripts/e2e.sh` counts skipped tests as failures; do not register a test for a project or width where it does not apply.

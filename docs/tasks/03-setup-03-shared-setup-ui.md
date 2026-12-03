# Task 03-03: Shared setup building blocks (role, sheet, segmented control)

- Chapter: 03-setup
- Owner: test-engineer (tests first), then frontend-dev
- Status: planned
- Design: edit sheets of `stitch_design/sala_mobile_*` ("Modifica tavolo") and
  `impostazioni_orari_mobile_*` ("Modifica turno"), their desktop dialogs; segmented controls
  "Automatica / Manuale" (`impostazioni_regole_*`) and "Slot liberi / Orari fissi"
- Patterns to reuse: chapter file, Shared conventions (Roles, Error mapping, testIDs);
  design review B6, M15; `docs/architecture.md` Responsive shell (edit forms row)

## Goal

Provide the pieces every setup screen needs: the user's role, a form sheet / dialog and a
segmented control, and move `ReadOnlyNotice` to the new `Icon`.

## Files to create or change

- `src/features/auth/useRole.ts` (new): `{ role, canEdit, isLoading }` as in Shared
  conventions (one membership → its role; several → match `GET /restaurant` id; unknown →
  `canEdit: false`).
- `src/components/FormSheet.tsx` (new): bottom sheet below 1024 px, centred dialog at 1024 px
  and above; title, close button with accessible name, content, sticky actions slot; Esc and
  the scrim close it; focus moves into it on open and back to the opener on close; modal
  semantics on web (`role=dialog`, `aria-modal`, labelled by the title); testID `form-sheet`.
- `src/components/SegmentedControl.tsx` (new): options with labels, `value`, `onChange`,
  `disabled`; radio-group semantics (one selected, arrow keys on web), 44 px targets.
- `src/components/ReadOnlyNotice.tsx`: use `Icon` (`lock`).
- i18n `common.json` (it, en): `common.errors.*`, `common.weekdays.*`,
  `common.weekdaysShort.*`, sheet close label.
- Test helpers (test-engineer): `src/test/setupHandlers.ts` as described in Shared
  conventions (fixtures for every setup endpoint, `meBody` with a role).

4 source files.

## Endpoints used

- `GET /api/v1/manager/me` (through `useMe`), `GET /api/v1/manager/restaurant` (only with
  several memberships).

## Acceptance criteria

- `useRole`: OWNER → `canEdit` true; MANAGER, STAFF → false; loading or `/me` error → false;
  two memberships → the one matching the restaurant id; no `/restaurant` request with one
  membership.
- `FormSheet`: renders as a sheet at 375 px and as a dialog at 1280 px (container testIDs,
  not layout values); Esc and close button call `onClose`; focus returns to the opener;
  dialog role and accessible name from the title.
- `SegmentedControl`: one option selected, `onChange` on press, disabled state, accessible
  role and selected state.
- `ReadOnlyNotice` tests unchanged and green.
- Tokens only, no hard-coded sizes or colours; lint, typecheck, Jest, Playwright green; web
  check of sheet and dialog at 375 and 1280 px, light and dark, keyboard (Tab, Esc).
- One line in `docs/progress.md`.

## Backend check

`useRole` against the local backend: an owner from the seed script (03-01) gets
`canEdit: true` (checked through the screens of 04–07; here only `GET /me` shape).
Story E1-7. Non-OWNER roles cannot be created on the backend in v1 (backend D11): MSW only.

## Out of scope

- Unsaved-changes guard on navigation (see the lead's open point in the chapter plan).
- Toasts.

## Dependencies

03-02 (`Icon`).

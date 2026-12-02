# Task: fonts and icon set (devops)

- Owner: devops agent
- Requested by: lead, 2026-12-02
- Source: `docs/design/review.md` (m15), `docs/design/tokens.md` (Typography)
- Status: packages installed and coverage checked (2026-12-02); font loading belongs to task 01-05

## Context

The design uses three Google Fonts and Material Symbols icons. Dependencies are the devops
agent's job (CLAUDE.md), so the lead does not install them. v1 is a responsive web app built
with Expo (`docs/spec.md`); the repository has no `package.json` yet, so these dependencies
are added when the Expo project is scaffolded, or right after.

## Dependencies to add

| Package | Why | Notes |
|---------|-----|-------|
| `expo-font` | load the bundled font files on web and native | Expo SDK package, install with `npx expo install` |
| `@expo-google-fonts/alata` | Alata 400 (display, headline) | only weight 400 |
| `@expo-google-fonts/instrument-sans` | Instrument Sans 400, 500, 600 (title, body, label) | do not load 700: no token uses it |
| `@expo-google-fonts/spline-sans-mono` | Spline Sans Mono 500, 600 (times, codes, amounts) | do not load 400: no token uses it |
| `@expo/vector-icons` (`MaterialIcons`) | icons | already part of the Expo SDK; no new package if the coverage check below passes |

Fonts must be bundled with the app (no runtime request to Google Fonts), for privacy and to
avoid layout shifts.

## Icon coverage check

The Stitch export uses these Material Symbols (Outlined) names. Check that each one exists in
`@expo/vector-icons` `MaterialIcons` (names use `-` instead of `_`):

table_restaurant, more_vert, add, grid_view, today, settings, list_alt, calendar_month,
countertops, search, chevron_right, chevron_left, expand_more, close, menu, logout,
unfold_more, content_copy, warning, link, group, calendar_today, radio_button_unchecked,
check_circle, language, schedule, mail, hourglass_top, event_busy, call, visibility,
search_off, remove, key, how_to_reg, event_note, delete, deck, arrow_back, wb_sunny, tune,
storefront, person, notifications, nights_stay, filter_list, date_range, arrow_upward.

If any icon is missing, report the list and a proposal (substitute icon, or a dedicated
Material Symbols package) before adding a new dependency. One icon set only.

## Acceptance criteria

- The packages above are in `package.json` with versions compatible with the Expo SDK in use.
- Fonts load on web (Chrome, Safari iOS) and the app does not render text before they are
  ready (launch loading state).
- Icon coverage report attached to this task.
- Lint, typecheck and tests green.
- New dependencies listed in the task report.

## Icon coverage report (2026-12-02)

Checked against the glyph map of `@expo/vector-icons` 15.1.1 (`MaterialIcons`), with `_`
replaced by `-`: all 48 names of the list are present, none is missing (including
`table-restaurant`, `countertops`, `nights-stay`, `how-to-reg`, `hourglass-top`). No substitute
icon and no extra package are needed.

Note for the design: `MaterialIcons` is the filled "Material Icons" family, not the
"Material Symbols Outlined" variant used by the Stitch export; the glyph names match but some
shapes are heavier. If the outlined look is required, that is a design decision (a dedicated
package would be a new dependency, to be proposed first).

## Installed (versions from `npx expo install`, SDK 58)

`expo-font` ~58.0.12, `@expo-google-fonts/alata` ^0.4.1, `@expo-google-fonts/instrument-sans`
^0.4.2, `@expo-google-fonts/spline-sans-mono` ^0.4.2, `@expo/vector-icons` ^15.0.2 (declared
explicitly in `package.json`; resolved 15.1.1). Font loading code (and the launch loading
state) is task 01-05, not done here.

## Related, not part of this task

- Content Security Policy on the web host (ADR 001, recommended).
- Web host on the same site as the API, CORS with credentials (ADR 001), to be agreed
  with the backend.

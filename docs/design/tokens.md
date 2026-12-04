# Design tokens

Source: `stitch_design/hold_my_table_design_system.md` (dark, "Service Dark") and
`stitch_design/hold_my_table_light_design_system.md` (light, "Service Light"), cross-checked
with the Tailwind config embedded in every Stitch screen (identical values).
`src/theme/` must implement exactly these tokens. All sizes are in px in the source and map
1:1 to React Native points / dp.

Changes against the Stitch source are marked **[added]** or **[changed]** and come from
`docs/design/review.md`.

## Colors

Semantic roles follow Material 3 naming. Components use roles, never raw hex.

| Token | Dark | Light |
|-------|------|-------|
| primary | #ACCBE0 | #203E4F |
| on-primary | #012434 | #FFFFFF |
| primary-container | #5B788B | #385567 |
| on-primary-container | #FFFFFF | #FFFFFF |
| secondary | #BDC8D1 | #556068 |
| on-secondary | #182229 | #FFFFFF |
| secondary-container | #6B767E | #D6E1EB |
| on-secondary-container | #FFFFFF | #182229 |
| tertiary | #E9BF96 | #503516 |
| on-tertiary | #321C02 | #FFFFFF |
| tertiary-container | #906E4A | #6A4C2B |
| on-tertiary-container | #FFFFFF | #FFFFFF |
| error | #FFB4AB | #BA1A1A |
| on-error | #4B0002 | #FFFFFF |
| error-container | #DA342E | #FFDAD5 |
| on-error-container | #FFFFFF | #930009 |
| background | #121316 | #FAF9FA |
| on-background | #E3E2E6 | #1A1C1D |
| surface | #121316 | #FAF9FA |
| surface-dim | #121316 | #DADADB |
| surface-bright | #3F4043 | #FAF9FA |
| surface-container-lowest | #090A0D | #FFFFFF |
| surface-container-low | #1C1D20 | #F4F3F5 |
| surface-container | #232427 | #EEEDEF |
| surface-container-high | #2E2F32 | #E9E8E9 |
| surface-container-highest | #393A3D | #E3E2E4 |
| on-surface | #F5F4F8 | #1A1C1D |
| surface-variant | #42474C | #DEE3E8 |
| on-surface-variant | #C2C7CC | #42474C |
| outline | #9BA0A5 | #72787C |
| outline-variant | #70757A | #C2C7CC |
| inverse-surface | #E3E2E6 | #2F3032 |
| inverse-on-surface | #2F3033 | #F1F0F2 |
| inverse-primary | #385567 | #ACCBE0 |
| neutral-20 | #2F3033 | #E3E2E6 |
| neutral-30 | #46474A | #D8D7DB |
| neutral-80 | #C7C6CA | #46474A |
| neutral-90 | #E3E2E6 | #1A1C1D |
| scrim **[added]** | surface-container-lowest @ 80 % | surface-container-lowest @ 80 % |

### Reservation status colors

Reserved for reservation states only (not for fill levels or other meanings).

| Token | Dark | Light |
|-------|------|-------|
| status-pending | #FFB95F | #8F4E00 |
| on-status-pending | #472A00 | #FFFFFF |
| status-pending-container | #653E00 | #FFDDB8 |
| on-status-pending-container | #FFDDB8 | #472A00 |
| status-confirmed | #4AE176 | #006E2E |
| on-status-confirmed | #003915 | #FFFFFF |
| status-confirmed-container | #005321 | #C7F7D4 |
| on-status-confirmed-container | #6BFF8F | #003915 |
| status-arrived | #ADC6FF | #0052B4 |
| on-status-arrived | #002E6A | #FFFFFF |
| status-arrived-container | #004395 | #D8E2FF |
| on-status-arrived-container | #D8E2FF | #002E6A |
| status-noshow | #FFB3AD | #BA1A1A |
| on-status-noshow | #68000A | #FFFFFF |
| status-noshow-container | #930013 | #FFDAD7 |
| on-status-noshow-container | #FFDAD7 | #68000A |

### Status → chip mapping

| API status | Label (it) | Background | Text | Extra |
|------------|-----------|-----------|------|-------|
| PENDING | In attesa | status-pending-container | on-status-pending-container | 1 px border status-pending |
| AWAITING_CARD **[added]** | In attesa carta | transparent | status-pending | 1 px border status-pending |
| CONFIRMED | Confermata | status-confirmed-container | on-status-confirmed-container | 1 px border status-confirmed |
| SEATED | Arrivato | status-arrived-container | on-status-arrived-container | 1 px border status-arrived |
| COMPLETED | Completata | neutral-30 | neutral-90 | — |
| NO_SHOW | No-show | status-noshow-container | on-status-noshow-container | 1 px border status-noshow |
| CANCELLED_BY_GUEST, CANCELLED_BY_RESTAURANT | Cancellata | neutral-20 | neutral-80 | strikethrough |
| REJECTED **[added]** | Rifiutata | neutral-20 | neutral-80 | strikethrough |
| EXPIRED | Scaduta | transparent | on-surface-variant | 1 px border outline |

### Usage rules

- Input border: `outline` **[changed]** (Stitch uses `outline-variant`, which fails 3:1 in light).
- Dividers and card borders: `outline-variant`, 1 px.
- Disabled content: `outline` text on `surface-container-lowest`.
- Note indicator icon: `tertiary`; allergy / warning note: `status-pending`.

## Typography

Families: **Alata** (display, headline), **Instrument Sans** (title, body, label),
**Spline Sans Mono** (times, codes, amounts; tabular numbers).

| Token | Family | Size | Weight | Line height | Letter spacing |
|-------|--------|------|--------|-------------|----------------|
| display-lg | Alata | 36 | 400 | 44 | -0.5 |
| headline-lg | Alata | 28 | 400 | 36 | -0.25 |
| headline-md | Alata | 22 | 400 | 28 | 0 |
| headline-sm | Alata | 18 | 400 | 24 | 0 |
| title-md | Instrument Sans | 16 | 600 | 24 | 0 |
| body-lg | Instrument Sans | 16 | 400 | 24 | 0 |
| body-md | Instrument Sans | 14 | 400 | 20 | 0 |
| label-lg | Instrument Sans | 14 | 600 | 20 | 0.1 |
| label-md | Instrument Sans | 12 | 600 | 16 | 0.2 |
| label-sm | Instrument Sans | 12 | 500 | 16 | 0.2 |
| mono-lg | Spline Sans Mono | 16 | 600 | 24 | 0 |
| mono-md | Spline Sans Mono | 14 | 500 | 20 | 0 |
| mono-sm | Spline Sans Mono | 12 | 500 | 16 | 0 |

- `display-lg-mobile` (28/36/-0.25) is identical to `headline-lg`: removed **[changed]**,
  use `headline-lg`.
- Mobile uses `headline-lg` as the largest size; `display-lg` is for tablet/desktop only.
- Text must scale with the system font size; line heights scale proportionally.
- Weights must be loaded as separate font files (Instrument Sans 400/500/600,
  Spline Sans Mono 500/600, Alata 400).

## Spacing

Base unit 8, half-step 4.

| Token | Value |
|-------|-------|
| gutter-xs | 4 |
| gutter-sm | 8 |
| gutter-sm2 **[added]** | 12 |
| gutter-md | 16 |
| gutter-lg | 24 |
| gutter-xl | 32 |
| section | 48 |
| page-margin | 24 (desktop/tablet) |
| page-margin-mobile **[added]** | 16 |

`gutter-sm2` covers the 12 px padding used 143 times in the Stitch markup (`p-3`, `gap-3`).
Mobile screens use 16 px side margins in the export.

## Sizes **[added]**

| Token | Value | Use |
|-------|-------|-----|
| touch-target | 44 (iOS) / 48 (Android) | minimum height and width of any interactive element |
| button-primary-height | 48 | primary CTA (`min-h-12`) |
| fab | 56 | floating action button (Android only) |
| icon-md | 24 | default icon |
| icon-sm | 20 | icons inside chips and rows |
| app-mark | 40 | logo tile |
| progress-bar-height | 8 | onboarding progress |
| calendar-cell-min-height | 56 | month grid cell |
| sidebar-width | 240 | left sidebar in the expanded layout (`docs/spec.md`, Layouts and breakpoints; added 2026-12-02, task 01-06) |
| compact-content-max-width | 600 | max width of centred content in the compact layout (`docs/spec.md`; added 2026-12-02, task 01-06) |
| content-max-width | 960 | max width of centred list content on wide screens (added 2026-12-03, task 03-07) |
| detail-panel-width | 420 | side panel of the reservation detail on wide screens (Oggi design `lg:w-[420px]`; added 2026-12-03, task 04-01) |

## Radii

| Token | Value | Use |
|-------|-------|-----|
| sm | 4 | small tags |
| DEFAULT | 8 | buttons, inputs, chips (non-pill) |
| md | 12 | cards, sheets |
| lg | 16 | large containers, bottom sheet top corners |
| xl | 24 | — |
| full | 9999 | status chips, avatars, FAB, switches |

## Shadows / elevation

No shadows in either theme: depth is expressed by tonal layering and 1 px `outline-variant`
borders.

| Level | Surface |
|-------|---------|
| 0 — page | surface |
| 1 — card, list row | surface-container-low |
| 2 — nested card, input, hovered/pressed | surface-container |
| 3 — selected row, secondary button | surface-container-high |
| 4 — highest emphasis | surface-container-highest |
| Navigation (tab bar, sidebar) | surface-container-lowest |
| Overlay (sheet, dialog) | surface-container-low over `scrim` |

Shadow tokens: none. If Android needs elevation on a sheet for legibility, use
`elevation: 0` plus the `scrim`; do not introduce ad-hoc shadows.

## Motion

| Token | Duration | Easing |
|-------|----------|--------|
| state-change | 100 ms | ease-out |
| surface-enter | 200 ms | cubic-bezier(0.2, 0, 0, 1) |
| surface-exit | 150 ms | cubic-bezier(0.3, 0, 1, 1) |

Animate only opacity, transform and color. Respect the system "reduce motion" setting.
Pressed state: scale 0.98.

## Content rules

- Italian and English UI, sentence case.
- 24-hour times and € amounts in a mono token with tabular numbers.
- Action verbs: Arrivato, Conferma, Rifiuta, Nuova prenotazione, Esci.
- Hospitality terms: Coperti, Tavolo, Bancone, Turno, Pranzo, Cena.

---
name: "Hold My Table — Service Dark"
description: "High-contrast dark-mode design system for restaurant host stands and floor staff working in dim dining rooms."
---

## Overview

Hold My Table is built for fast, low-glare service in a dim dining room at **Sushi Kō**. The visual language pairs a deep sumi-charcoal canvas with high-contrast ivory typography, crisp tabular monospace timestamps, and unmistakable semantic status chips. Every interactive control meets a 44px minimum hit target so hosts and floor staff can tap reliably on a desktop stand, tablet, or phone mid-service.

## Colors

The palette uses deep neutral charcoal surfaces (`#121316` to `#393A3D`) to eliminate screen glare in low-light rooms, paired with a cool slate-mist primary (`#ACCBE0`) for primary actions and warm cedar (`#E9BF96`) for secondary highlights. Status colors are strictly reserved for reservation states so staff can scan a shift timeline at a glance:

- **In attesa:** Amber (`status-pending-container` / `on-status-pending-container`)
- **Confermata:** Green (`status-confirmed-container` / `on-status-confirmed-container`)
- **Arrivato:** Blue (`status-arrived-container` / `on-status-arrived-container`)
- **Completata:** Neutral grey (`neutral-30` / `neutral-90`)
- **No-show:** Red (`status-noshow-container` / `on-status-noshow-container`)
- **Cancellata / Rifiutata:** Muted grey (`neutral-20` / `neutral-80`) with strikethrough text
- **Scaduta:** Transparent surface with `outline` border and `on-surface-variant` text

```yaml
colors:
  primary: "#ACCBE0"
  on-primary: "#012434"
  primary-container: "#5B788B"
  on-primary-container: "#FFFFFF"
  secondary: "#BDC8D1"
  on-secondary: "#182229"
  secondary-container: "#6B767E"
  on-secondary-container: "#FFFFFF"
  tertiary: "#E9BF96"
  on-tertiary: "#321C02"
  tertiary-container: "#906E4A"
  on-tertiary-container: "#FFFFFF"
  error: "#FFB4AB"
  on-error: "#4B0002"
  error-container: "#DA342E"
  on-error-container: "#FFFFFF"
  background: "#121316"
  on-background: "#E3E2E6"
  surface: "#121316"
  surface-dim: "#121316"
  surface-bright: "#3F4043"
  surface-container-lowest: "#090A0D"
  surface-container-low: "#1C1D20"
  surface-container: "#232427"
  surface-container-high: "#2E2F32"
  surface-container-highest: "#393A3D"
  on-surface: "#F5F4F8"
  surface-variant: "#42474C"
  on-surface-variant: "#C2C7CC"
  outline: "#9BA0A5"
  outline-variant: "#70757A"
  inverse-surface: "#E3E2E6"
  inverse-on-surface: "#2F3033"
  inverse-primary: "#385567"
  neutral-20: "#2F3033"
  neutral-30: "#46474A"
  neutral-80: "#C7C6CA"
  neutral-90: "#E3E2E6"
  status-pending: "#FFB95F"
  on-status-pending: "#472A00"
  status-pending-container: "#653E00"
  on-status-pending-container: "#FFDDB8"
  status-confirmed: "#4AE176"
  on-status-confirmed: "#003915"
  status-confirmed-container: "#005321"
  on-status-confirmed-container: "#6BFF8F"
  status-arrived: "#ADC6FF"
  on-status-arrived: "#002E6A"
  status-arrived-container: "#004395"
  on-status-arrived-container: "#D8E2FF"
  status-noshow: "#FFB3AD"
  on-status-noshow: "#68000A"
  status-noshow-container: "#930013"
  on-status-noshow-container: "#FFDAD7"
```

## Typography

Three Google Fonts create clear visual separation during fast service: **Alata** gives headings and KPI numerals a calm architectural presence; **Instrument Sans** keeps UI labels, guest names, and controls crisp at every size; **Spline Sans Mono** locks 24-hour times, reservation codes, and currency figures into strict tabular alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Alata"
    fontSize: 36px
    fontWeight: 400
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Alata"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Alata"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "Spline Sans Mono"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop (`1440px`) uses a persistent `240px` left sidebar and a fluid main canvas split into a `12-column` grid (`2/3` timeline table, `1/3` action & capacity rail). All spacing follows an `8px` base unit (`4px` half-step for compact chip padding). Every interactive button, nav link, and table action enforces a `44px` minimum height (`min-h-[44px]`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Depth is expressed through **tonal layering** and crisp `1px` `outline-variant` borders rather than heavy drop shadows, which disappear on dark surfaces. The sidebar sits on `surface-container-lowest`, the main workspace on `surface`, cards on `surface-container-low`, and interactive hover or segmented states on `surface-container` / `surface-container-high`.

## Shapes

Moderately rounded corners (`12px` for cards, `8px` for buttons and inputs, `9999px` for status chips and avatars) keep the interface approachable yet structured.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are immediate and restrained (`100ms` color/opacity feedback on hover and press) so the interface never delays a host tapping "Arrivato" or "Conferma" during rush. Respect `prefers-reduced-motion` and animate only `opacity`, `transform`, and color.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

All interface copy is in **Italian**, concise, and action-oriented:

- **Capitalisation:** Sentence case for headings, buttons, and labels.
- **Times & Currency:** 24-hour clock (`19:00`, `20:30`) and `€` currency in `Spline Sans Mono` with `tabular-nums`.
- **Action Labels:** Direct verbs (`Arrivato`, `Conferma`, `Rifiuta`, `Nuova prenotazione`, `Esci`).
- **Terminology:** Consistent hospitality terms (`Coperti`, `Tavolo`, `Bancone`, `Turno`, `Pranzo`, `Cena`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`

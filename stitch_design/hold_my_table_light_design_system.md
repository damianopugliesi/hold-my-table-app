---
name: "Hold My Table — Service Light"
description: "High-contrast light-mode design system for restaurant host stands and floor staff working in bright dining rooms and daytime service."
---

## Overview

Hold My Table Light adapts the Sushi Kō service interface for bright daylight dining rooms and sunlit terraces. It pairs a warm alabaster canvas (`#FAF9FA`) and crisp white sidebar (`#FFFFFF`) with deep slate-indigo primary actions (`#203E4F`), warm cedar highlights (`#503516`), and high-contrast semantic status chips.

## Colors

```yaml
colors:
  primary: "#203E4F"
  on-primary: "#FFFFFF"
  primary-container: "#385567"
  on-primary-container: "#FFFFFF"
  secondary: "#556068"
  on-secondary: "#FFFFFF"
  secondary-container: "#D6E1EB"
  on-secondary-container: "#182229"
  tertiary: "#503516"
  on-tertiary: "#FFFFFF"
  tertiary-container: "#6A4C2B"
  on-tertiary-container: "#FFFFFF"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD5"
  on-error-container: "#930009"
  background: "#FAF9FA"
  on-background: "#1A1C1D"
  surface: "#FAF9FA"
  surface-dim: "#DADADB"
  surface-bright: "#FAF9FA"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F4F3F5"
  surface-container: "#EEEDEF"
  surface-container-high: "#E9E8E9"
  surface-container-highest: "#E3E2E4"
  on-surface: "#1A1C1D"
  surface-variant: "#DEE3E8"
  on-surface-variant: "#42474C"
  outline: "#72787C"
  outline-variant: "#C2C7CC"
  inverse-surface: "#2F3032"
  inverse-on-surface: "#F1F0F2"
  inverse-primary: "#ACCBE0"
  neutral-20: "#E3E2E6"
  neutral-30: "#D8D7DB"
  neutral-80: "#46474A"
  neutral-90: "#1A1C1D"
  status-pending: "#8F4E00"
  on-status-pending: "#FFFFFF"
  status-pending-container: "#FFDDB8"
  on-status-pending-container: "#472A00"
  status-confirmed: "#006E2E"
  on-status-confirmed: "#FFFFFF"
  status-confirmed-container: "#C7F7D4"
  on-status-confirmed-container: "#003915"
  status-arrived: "#0052B4"
  on-status-arrived: "#FFFFFF"
  status-arrived-container: "#D8E2FF"
  on-status-arrived-container: "#002E6A"
  status-noshow: "#BA1A1A"
  on-status-noshow: "#FFFFFF"
  status-noshow-container: "#FFDAD7"
  on-status-noshow-container: "#68000A"
```

## Typography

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

## Shapes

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

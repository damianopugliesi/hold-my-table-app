/**
 * Task 01-02. Assumed public API (src/theme/index.ts re-exports everything below).
 *
 * Named exports of tokens.ts, all keys camelCase versions of the tokens.md names
 * (on-primary -> onPrimary, surface-container-lowest -> surfaceContainerLowest,
 * status-pending -> statusPending, neutral-20 -> neutral20, display-lg -> displayLg):
 *
 *   colors:     { light: ColorTokens; dark: ColorTokens }   // hex strings, upper case as in tokens.md
 *               scrim is an 8-digit hex: surface-container-lowest at 80 % alpha
 *               (dark '#090A0DCC', light '#FFFFFFCC')
 *   typography: Record<'displayLg'|'headlineLg'|'headlineMd'|'headlineSm'|'titleMd'|'bodyLg'|
 *               'bodyMd'|'labelLg'|'labelMd'|'labelSm'|'monoLg'|'monoMd'|'monoSm', {
 *                 fontFamily: string; fontSize: number; fontWeight: '400'|'500'|'600';
 *                 lineHeight: number; letterSpacing: number }>
 *               fontFamily starts with 'Alata', 'InstrumentSans' or 'SplineSansMono'
 *               (expo-google-fonts style names, e.g. 'InstrumentSans_600SemiBold').
 *               No displayLgMobile token.
 *   spacing:    gutterXs, gutterSm, gutterSm2, gutterMd, gutterLg, gutterXl, section,
 *               pageMargin, pageMarginMobile (numbers)
 *   sizes:      touchTarget (44 on iOS, 48 on Android; jest-expo runs as iOS), buttonPrimaryHeight,
 *               fab, iconMd, iconSm, appMark, progressBarHeight, calendarCellMinHeight (numbers)
 *   radii:      sm, default, md, lg, xl, full (numbers)
 *   motion:     stateChange | surfaceEnter | surfaceExit : { duration: number (ms); easing: string }
 */
import { colors, motion, radii, sizes, spacing, typography } from "./tokens";

describe("colors", () => {
  it("has the same keys in light and dark", () => {
    expect(Object.keys(colors.light).sort()).toEqual(Object.keys(colors.dark).sort());
  });

  it("matches tokens.md for the dark scheme (sample)", () => {
    expect(colors.dark).toMatchObject({
      primary: "#ACCBE0",
      onPrimary: "#012434",
      primaryContainer: "#5B788B",
      secondary: "#BDC8D1",
      tertiary: "#E9BF96",
      error: "#FFB4AB",
      errorContainer: "#DA342E",
      background: "#121316",
      surfaceContainerLowest: "#090A0D",
      surfaceContainerHighest: "#393A3D",
      onSurface: "#F5F4F8",
      outline: "#9BA0A5",
      outlineVariant: "#70757A",
      inversePrimary: "#385567",
      neutral20: "#2F3033",
      neutral90: "#E3E2E6",
    });
  });

  it("matches tokens.md for the light scheme (sample)", () => {
    expect(colors.light).toMatchObject({
      primary: "#203E4F",
      onPrimary: "#FFFFFF",
      primaryContainer: "#385567",
      secondaryContainer: "#D6E1EB",
      tertiary: "#503516",
      error: "#BA1A1A",
      errorContainer: "#FFDAD5",
      background: "#FAF9FA",
      surfaceDim: "#DADADB",
      surfaceContainerLowest: "#FFFFFF",
      surfaceContainerHighest: "#E3E2E4",
      onSurface: "#1A1C1D",
      outline: "#72787C",
      outlineVariant: "#C2C7CC",
      inversePrimary: "#ACCBE0",
      neutral20: "#E3E2E6",
      neutral90: "#1A1C1D",
    });
  });

  it("defines scrim as surface-container-lowest at 80 % in both schemes", () => {
    expect(colors.dark.scrim).toBe("#090A0DCC");
    expect(colors.light.scrim).toBe("#FFFFFFCC");
  });

  it("has the reservation status colours in both schemes", () => {
    expect(colors.dark).toMatchObject({
      statusPending: "#FFB95F",
      onStatusPending: "#472A00",
      statusPendingContainer: "#653E00",
      onStatusPendingContainer: "#FFDDB8",
      statusConfirmed: "#4AE176",
      onStatusConfirmedContainer: "#6BFF8F",
      statusArrived: "#ADC6FF",
      statusArrivedContainer: "#004395",
      statusNoshow: "#FFB3AD",
      onStatusNoshow: "#68000A",
      statusNoshowContainer: "#930013",
    });
    expect(colors.light).toMatchObject({
      statusPending: "#8F4E00",
      onStatusPending: "#FFFFFF",
      statusPendingContainer: "#FFDDB8",
      statusConfirmed: "#006E2E",
      statusConfirmedContainer: "#C7F7D4",
      statusArrived: "#0052B4",
      onStatusArrivedContainer: "#002E6A",
      statusNoshow: "#BA1A1A",
      onStatusNoshowContainer: "#68000A",
    });
  });
});

describe("typography", () => {
  it("matches tokens.md (sample)", () => {
    expect(typography.displayLg).toMatchObject({
      fontSize: 36,
      fontWeight: "400",
      lineHeight: 44,
      letterSpacing: -0.5,
    });
    expect(typography.headlineLg).toMatchObject({
      fontSize: 28,
      fontWeight: "400",
      lineHeight: 36,
      letterSpacing: -0.25,
    });
    expect(typography.titleMd).toMatchObject({ fontSize: 16, fontWeight: "600", lineHeight: 24 });
    expect(typography.bodyMd).toMatchObject({ fontSize: 14, fontWeight: "400", lineHeight: 20 });
    expect(typography.labelLg).toMatchObject({
      fontSize: 14,
      fontWeight: "600",
      lineHeight: 20,
      letterSpacing: 0.1,
    });
    expect(typography.labelSm).toMatchObject({
      fontSize: 12,
      fontWeight: "500",
      lineHeight: 16,
      letterSpacing: 0.2,
    });
    expect(typography.monoLg).toMatchObject({ fontSize: 16, fontWeight: "600", lineHeight: 24 });
    expect(typography.monoSm).toMatchObject({ fontSize: 12, fontWeight: "500", lineHeight: 16 });
  });

  it("has exactly the 13 tokens of tokens.md and no display-lg-mobile", () => {
    expect(Object.keys(typography).sort()).toEqual(
      [
        "displayLg",
        "headlineLg",
        "headlineMd",
        "headlineSm",
        "titleMd",
        "bodyLg",
        "bodyMd",
        "labelLg",
        "labelMd",
        "labelSm",
        "monoLg",
        "monoMd",
        "monoSm",
      ].sort(),
    );
  });

  it("uses Alata for display and headline", () => {
    for (const key of ["displayLg", "headlineLg", "headlineMd", "headlineSm"] as const) {
      expect(typography[key].fontFamily).toMatch(/^Alata/);
      expect(typography[key].fontWeight).toBe("400");
    }
  });

  it("uses Instrument Sans for title, body and label with weights 400/500/600 only", () => {
    for (const key of ["titleMd", "bodyLg", "bodyMd", "labelLg", "labelMd", "labelSm"] as const) {
      expect(typography[key].fontFamily).toMatch(/^InstrumentSans/);
      expect(["400", "500", "600"]).toContain(typography[key].fontWeight);
    }
  });

  it("uses Spline Sans Mono for mono tokens with weights 500/600 only", () => {
    for (const key of ["monoLg", "monoMd", "monoSm"] as const) {
      expect(typography[key].fontFamily).toMatch(/^SplineSansMono/);
      expect(["500", "600"]).toContain(typography[key].fontWeight);
    }
  });

  it("only uses the three families named in tokens.md", () => {
    const families = new Set(
      (Object.values(typography) as { fontFamily: string }[]).map(
        (t) => t.fontFamily.split("_")[0],
      ),
    );
    expect([...families].sort()).toEqual(["Alata", "InstrumentSans", "SplineSansMono"]);
  });

  it("uses distinct font family names per weight (separate font files)", () => {
    expect(typography.bodyMd.fontFamily).not.toBe(typography.titleMd.fontFamily);
    expect(typography.bodyMd.fontFamily).not.toBe(typography.labelSm.fontFamily);
    expect(typography.monoLg.fontFamily).not.toBe(typography.monoMd.fontFamily);
  });
});

describe("spacing", () => {
  it("matches tokens.md including the [added] steps", () => {
    expect(spacing).toMatchObject({
      gutterXs: 4,
      gutterSm: 8,
      gutterSm2: 12,
      gutterMd: 16,
      gutterLg: 24,
      gutterXl: 32,
      section: 48,
      pageMargin: 24,
      pageMarginMobile: 16,
    });
  });
});

describe("sizes [added]", () => {
  it("matches tokens.md", () => {
    expect(sizes).toMatchObject({
      touchTarget: 44, // iOS (jest-expo default platform)
      buttonPrimaryHeight: 48,
      fab: 56,
      iconMd: 24,
      iconSm: 20,
      appMark: 40,
      progressBarHeight: 8,
      calendarCellMinHeight: 56,
    });
  });
});

describe("sizes.detailPanelWidth (task 04-01)", () => {
  it("is 420, the side panel width of the Oggi design", () => {
    expect(sizes.detailPanelWidth).toBe(420);
  });
});

describe("radii", () => {
  it("matches tokens.md", () => {
    expect(radii).toMatchObject({ sm: 4, default: 8, md: 12, lg: 16, xl: 24, full: 9999 });
  });
});

describe("motion", () => {
  it("matches tokens.md", () => {
    expect(motion.stateChange).toEqual({ duration: 100, easing: "ease-out" });
    expect(motion.surfaceEnter).toEqual({ duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" });
    expect(motion.surfaceExit).toEqual({ duration: 150, easing: "cubic-bezier(0.3, 0, 1, 1)" });
  });
});

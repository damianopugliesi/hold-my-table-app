import { Platform } from "react-native";

/**
 * Design tokens, mirrored 1:1 from docs/design/tokens.md.
 * This is the only place where raw colours and sizes are allowed.
 */

const light = {
  primary: "#203E4F",
  onPrimary: "#FFFFFF",
  primaryContainer: "#385567",
  onPrimaryContainer: "#FFFFFF",
  secondary: "#556068",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#D6E1EB",
  onSecondaryContainer: "#182229",
  tertiary: "#503516",
  onTertiary: "#FFFFFF",
  tertiaryContainer: "#6A4C2B",
  onTertiaryContainer: "#FFFFFF",
  error: "#BA1A1A",
  onError: "#FFFFFF",
  errorContainer: "#FFDAD5",
  onErrorContainer: "#930009",
  background: "#FAF9FA",
  onBackground: "#1A1C1D",
  surface: "#FAF9FA",
  surfaceDim: "#DADADB",
  surfaceBright: "#FAF9FA",
  surfaceContainerLowest: "#FFFFFF",
  surfaceContainerLow: "#F4F3F5",
  surfaceContainer: "#EEEDEF",
  surfaceContainerHigh: "#E9E8E9",
  surfaceContainerHighest: "#E3E2E4",
  onSurface: "#1A1C1D",
  surfaceVariant: "#DEE3E8",
  onSurfaceVariant: "#42474C",
  outline: "#72787C",
  outlineVariant: "#C2C7CC",
  inverseSurface: "#2F3032",
  inverseOnSurface: "#F1F0F2",
  inversePrimary: "#ACCBE0",
  neutral20: "#E3E2E6",
  neutral30: "#D8D7DB",
  neutral80: "#46474A",
  neutral90: "#1A1C1D",
  // surface-container-lowest at 80 % alpha (0xCC)
  scrim: "#FFFFFFCC",
  statusPending: "#8F4E00",
  onStatusPending: "#FFFFFF",
  statusPendingContainer: "#FFDDB8",
  onStatusPendingContainer: "#472A00",
  statusConfirmed: "#006E2E",
  onStatusConfirmed: "#FFFFFF",
  statusConfirmedContainer: "#C7F7D4",
  onStatusConfirmedContainer: "#003915",
  statusArrived: "#0052B4",
  onStatusArrived: "#FFFFFF",
  statusArrivedContainer: "#D8E2FF",
  onStatusArrivedContainer: "#002E6A",
  statusNoshow: "#BA1A1A",
  onStatusNoshow: "#FFFFFF",
  statusNoshowContainer: "#FFDAD7",
  onStatusNoshowContainer: "#68000A",
};

export type ColorTokens = { [K in keyof typeof light]: string };

const dark: ColorTokens = {
  primary: "#ACCBE0",
  onPrimary: "#012434",
  primaryContainer: "#5B788B",
  onPrimaryContainer: "#FFFFFF",
  secondary: "#BDC8D1",
  onSecondary: "#182229",
  secondaryContainer: "#6B767E",
  onSecondaryContainer: "#FFFFFF",
  tertiary: "#E9BF96",
  onTertiary: "#321C02",
  tertiaryContainer: "#906E4A",
  onTertiaryContainer: "#FFFFFF",
  error: "#FFB4AB",
  onError: "#4B0002",
  errorContainer: "#DA342E",
  onErrorContainer: "#FFFFFF",
  background: "#121316",
  onBackground: "#E3E2E6",
  surface: "#121316",
  surfaceDim: "#121316",
  surfaceBright: "#3F4043",
  surfaceContainerLowest: "#090A0D",
  surfaceContainerLow: "#1C1D20",
  surfaceContainer: "#232427",
  surfaceContainerHigh: "#2E2F32",
  surfaceContainerHighest: "#393A3D",
  onSurface: "#F5F4F8",
  surfaceVariant: "#42474C",
  onSurfaceVariant: "#C2C7CC",
  outline: "#9BA0A5",
  outlineVariant: "#70757A",
  inverseSurface: "#E3E2E6",
  inverseOnSurface: "#2F3033",
  inversePrimary: "#385567",
  neutral20: "#2F3033",
  neutral30: "#46474A",
  neutral80: "#C7C6CA",
  neutral90: "#E3E2E6",
  scrim: "#090A0DCC",
  statusPending: "#FFB95F",
  onStatusPending: "#472A00",
  statusPendingContainer: "#653E00",
  onStatusPendingContainer: "#FFDDB8",
  statusConfirmed: "#4AE176",
  onStatusConfirmed: "#003915",
  statusConfirmedContainer: "#005321",
  onStatusConfirmedContainer: "#6BFF8F",
  statusArrived: "#ADC6FF",
  onStatusArrived: "#002E6A",
  statusArrivedContainer: "#004395",
  onStatusArrivedContainer: "#D8E2FF",
  statusNoshow: "#FFB3AD",
  onStatusNoshow: "#68000A",
  statusNoshowContainer: "#930013",
  onStatusNoshowContainer: "#FFDAD7",
};

export const colors: { light: ColorTokens; dark: ColorTokens } = {
  light,
  dark,
};

export type TypographyToken = {
  fontFamily: string;
  fontSize: number;
  fontWeight: "400" | "500" | "600";
  lineHeight: number;
  letterSpacing: number;
};

export type TypographyName =
  | "displayLg"
  | "headlineLg"
  | "headlineMd"
  | "headlineSm"
  | "titleMd"
  | "bodyLg"
  | "bodyMd"
  | "labelLg"
  | "labelMd"
  | "labelSm"
  | "monoLg"
  | "monoMd"
  | "monoSm";

// Family names are those registered by the expo-google-fonts packages: one file per weight.
export const typography: Record<TypographyName, TypographyToken> = {
  displayLg: {
    fontFamily: "Alata_400Regular",
    fontSize: 36,
    fontWeight: "400",
    lineHeight: 44,
    letterSpacing: -0.5,
  },
  headlineLg: {
    fontFamily: "Alata_400Regular",
    fontSize: 28,
    fontWeight: "400",
    lineHeight: 36,
    letterSpacing: -0.25,
  },
  headlineMd: {
    fontFamily: "Alata_400Regular",
    fontSize: 22,
    fontWeight: "400",
    lineHeight: 28,
    letterSpacing: 0,
  },
  headlineSm: {
    fontFamily: "Alata_400Regular",
    fontSize: 18,
    fontWeight: "400",
    lineHeight: 24,
    letterSpacing: 0,
  },
  titleMd: {
    fontFamily: "InstrumentSans_600SemiBold",
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyLg: {
    fontFamily: "InstrumentSans_400Regular",
    fontSize: 16,
    fontWeight: "400",
    lineHeight: 24,
    letterSpacing: 0,
  },
  bodyMd: {
    fontFamily: "InstrumentSans_400Regular",
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 20,
    letterSpacing: 0,
  },
  labelLg: {
    fontFamily: "InstrumentSans_600SemiBold",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  labelMd: {
    fontFamily: "InstrumentSans_600SemiBold",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  labelSm: {
    fontFamily: "InstrumentSans_500Medium",
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
    letterSpacing: 0.2,
  },
  monoLg: {
    fontFamily: "SplineSansMono_600SemiBold",
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 24,
    letterSpacing: 0,
  },
  monoMd: {
    fontFamily: "SplineSansMono_500Medium",
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 20,
    letterSpacing: 0,
  },
  monoSm: {
    fontFamily: "SplineSansMono_500Medium",
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
    letterSpacing: 0,
  },
};

export const spacing = {
  gutterXs: 4,
  gutterSm: 8,
  gutterSm2: 12,
  gutterMd: 16,
  gutterLg: 24,
  gutterXl: 32,
  section: 48,
  pageMargin: 24,
  pageMarginMobile: 16,
};

export const sizes = {
  // 44 on iOS and web, 48 on Android (tokens.md)
  touchTarget: Platform.select({ android: 48, default: 44 }),
  buttonPrimaryHeight: 48,
  fab: 56,
  iconMd: 24,
  iconSm: 20,
  appMark: 40,
  progressBarHeight: 8,
  calendarCellMinHeight: 56,
  sidebarWidth: 240,
  compactContentMaxWidth: 600,
  contentMaxWidth: 960,
  detailPanelWidth: 420,
};

export const radii = {
  sm: 4,
  default: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export type MotionToken = { duration: number; easing: string };

export const motion: Record<"stateChange" | "surfaceEnter" | "surfaceExit", MotionToken> = {
  stateChange: { duration: 100, easing: "ease-out" },
  surfaceEnter: { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  surfaceExit: { duration: 150, easing: "cubic-bezier(0.3, 0, 1, 1)" },
};

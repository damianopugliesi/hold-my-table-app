import { useWindowDimensions } from "react-native";

export type Breakpoint = "compact" | "expanded";

const EXPANDED_MIN_WIDTH = 1024;

/** compact below 1024 px of window width, expanded from 1024 px. Works without ThemeProvider. */
export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  return width >= EXPANDED_MIN_WIDTH ? "expanded" : "compact";
}

import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Alata_400Regular } from "@expo-google-fonts/alata";
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from "@expo-google-fonts/instrument-sans";
import {
  SplineSansMono_500Medium,
  SplineSansMono_600SemiBold,
} from "@expo-google-fonts/spline-sans-mono";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Slot } from "expo-router";
import { I18nextProvider } from "react-i18next";

import { createQueryClient } from "@/features/auth/queryClient";
import { i18n } from "@/i18n";
import { ThemeProvider, useTheme } from "@/theme";

function LaunchState() {
  const { colors } = useTheme();
  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
  });
  return <View style={styles.root} />;
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Alata_400Regular,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    SplineSansMono_500Medium,
    SplineSansMono_600SemiBold,
  });
  const [queryClient] = useState(createQueryClient);

  return (
    <ThemeProvider>
      {loaded ? (
        <I18nextProvider i18n={i18n}>
          <QueryClientProvider client={queryClient}>
            <Slot />
          </QueryClientProvider>
        </I18nextProvider>
      ) : (
        <LaunchState />
      )}
    </ThemeProvider>
  );
}

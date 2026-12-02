import { useState } from "react";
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

import { LaunchScreen } from "@/components/LaunchScreen";
import { createQueryClient } from "@/features/auth/queryClient";
import { SessionGate } from "@/features/auth/SessionGate";
import { SessionProvider } from "@/features/auth/SessionProvider";
import { i18n } from "@/i18n";
import { ThemeProvider } from "@/theme";

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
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
      {loaded || fontError ? (
        <I18nextProvider i18n={i18n}>
          <QueryClientProvider client={queryClient}>
            <SessionProvider>
              <SessionGate>
                <Slot />
              </SessionGate>
            </SessionProvider>
          </QueryClientProvider>
        </I18nextProvider>
      ) : (
        <LaunchScreen />
      )}
    </ThemeProvider>
  );
}

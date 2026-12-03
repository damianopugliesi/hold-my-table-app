import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { ErrorState } from "@/components/ErrorState";
import { LaunchScreen } from "@/components/LaunchScreen";
import { OfflineBanner } from "@/components/OfflineBanner";
import { useTheme } from "@/theme";

import { useSession } from "./useSession";

/** Holds the routes back while the session is unknown; redirects belong to the guards (02-04). */
export function SessionGate({ children }: { children: ReactNode }) {
  const { status, retry } = useSession();
  const { colors } = useTheme();

  if (status === "checking") return <LaunchScreen />;

  if (status === "offline") {
    const styles = StyleSheet.create({
      root: { flex: 1, backgroundColor: colors.background },
      body: { flex: 1, justifyContent: "center" },
    });
    return (
      <View style={styles.root}>
        <OfflineBanner offline />
        <View style={styles.body}>
          <ErrorState onRetry={retry} />
        </View>
      </View>
    );
  }

  return <>{children}</>;
}

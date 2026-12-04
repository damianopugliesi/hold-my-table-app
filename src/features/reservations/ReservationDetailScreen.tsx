import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ViewStyle } from "react-native";

import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { useModalDialog } from "@/components/useModalDialog";
import { useRestaurant } from "@/features/settings/api";
import { ApiProblemError, traceIdOf } from "@/features/setup/apiProblem";
import { DASHBOARD_KEY, type Dashboard } from "@/features/today/api";
import { i18n } from "@/i18n";
import { useBreakpoint, useTheme } from "@/theme";

import { useReservationByCode } from "./api";
import { ReservationDetail } from "./ReservationDetail";
import { useIsOnline } from "./useIsOnline";

/**
 * `/reservations/<code>`: the reservation as a bottom sheet below 1024 px and a right side panel
 * from 1024 px, in a transparent `Modal` like `FormSheet` (ADR 007: covers the tab bar, one named
 * dialog on the web, Esc, focus in and back to the opener). The route is presented as a
 * `transparentModal` stack screen (`app/(app)/_layout.tsx`), so Oggi stays mounted behind it.
 */
export function ReservationDetailScreen() {
  const { t } = useTranslation("reservations", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const online = useIsOnline();
  const { code } = useLocalSearchParams<{ code: string }>();
  const reservation = useReservationByCode(code);
  const cachedZone = client.getQueryData<Dashboard>(DASHBOARD_KEY)?.timezone;
  const restaurant = useRestaurant(cachedZone === undefined);
  const timezone = cachedZone ?? restaurant.data?.timezone;

  const isWeb = Platform.OS === "web";
  const panel = useBreakpoint() === "expanded";
  const closed = useRef(false);
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
  const styles = StyleSheet.create({
    root: {
      ...StyleSheet.absoluteFill,
      zIndex: 1000,
      justifyContent: "flex-end",
      alignItems: panel ? "flex-end" : "stretch",
      ...(isWeb ? ({ position: "fixed" } as unknown as ViewStyle) : null),
    },
    scrim: {
      ...StyleSheet.absoluteFill,
      backgroundColor: panel ? "transparent" : colors.scrim,
    },
    surface: {
      backgroundColor: colors.surfaceContainerLow,
      borderColor: colors.outlineVariant,
      overflow: "hidden",
      ...(panel
        ? { width: sizes.detailPanelWidth, maxWidth: "100%", height: "100%", borderLeftWidth: 1 }
        : {
            width: "100%",
            maxHeight: "90%",
            borderTopWidth: 1,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
          }),
    },
    handle: {
      alignSelf: "center",
      width: spacing.gutterXl + spacing.gutterSm,
      height: spacing.gutterXs,
      marginTop: spacing.gutterSm,
      borderRadius: radii.full,
      backgroundColor: colors.outlineVariant,
    },
    closeRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
    },
    close: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.default,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainer,
    },
    body: {
      padding: panel ? spacing.gutterLg : spacing.gutterMd,
      paddingTop: panel ? spacing.gutterLg : spacing.gutterMd,
      gap: spacing.gutterMd,
    },
    notFound: { gap: spacing.gutterMd, alignItems: "flex-start" },
    notFoundText: { ...typography.bodyLg, color: colors.onSurface },
    notFoundLink: {
      minHeight: sizes.touchTarget,
      justifyContent: "center",
      paddingHorizontal: spacing.gutterSm,
    },
    notFoundLinkText: { ...typography.labelLg, color: colors.primary },
  });

  const error: unknown = reservation.error;
  const notFound =
    reservation.data === null || (error instanceof ApiProblemError && error.status === 404);
  const closeButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tc("sheet.close")}
      onPress={close}
      style={styles.close}
    >
      <Icon name="close" color={colors.onSurface} />
    </Pressable>
  );
  let content;
  let standaloneClose = true;
  if (reservation.data) {
    content =
      timezone === undefined ? (
        <LoadingState />
      ) : (
        <ReservationDetail
          item={reservation.data}
          now={new Date()}
          timezone={timezone}
          headerAction={closeButton}
        />
      );
    standaloneClose = timezone === undefined;
  } else if (notFound) {
    content = (
      <View testID="reservation-not-found" style={styles.notFound}>
        <Text style={styles.notFoundText}>{t("errors.NOT_FOUND")}</Text>
        <Link href="/" replace asChild>
          <Pressable accessibilityRole="link" style={styles.notFoundLink}>
            <Text style={styles.notFoundLinkText}>{t("detail.notFoundLink")}</Text>
          </Pressable>
        </Link>
      </View>
    );
  } else if (reservation.isError) {
    content = <ErrorState onRetry={() => void reservation.refetch()} traceId={traceIdOf(error)} />;
  } else if (restaurant.isError && timezone === undefined) {
    content = (
      <ErrorState onRetry={() => void restaurant.refetch()} traceId={traceIdOf(restaurant.error)} />
    );
  } else {
    content = <LoadingState />;
  }

  const { modalProps, panelProps } = useModalDialog({ title: t("detail.title"), onClose: close });

  return (
    <Modal
      transparent
      animationType="none"
      {...modalProps}
      supportedOrientations={["portrait", "landscape"]}
    >
      <View accessibilityViewIsModal style={styles.root}>
        <Pressable
          testID="reservation-detail-scrim"
          accessible={false}
          onPress={close}
          style={styles.scrim}
        />
        <View
          testID={panel ? "reservation-detail-panel" : "reservation-detail-sheet"}
          {...panelProps}
          style={styles.surface}
        >
          {panel ? null : <View accessibilityElementsHidden style={styles.handle} />}
          <OfflineBanner offline={!online} />
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {standaloneClose ? <View style={styles.closeRow}>{closeButton}</View> : null}
            {content}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

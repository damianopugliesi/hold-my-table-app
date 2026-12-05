import { useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { ViewStyle } from "react-native";

import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { useModalDialog } from "@/components/useModalDialog";
import { useAreas, useTables } from "@/features/floor/api";
import { useRestaurant } from "@/features/settings/api";
import { useShifts } from "@/features/settings/shiftsApi";
import { traceIdOf } from "@/features/setup/apiProblem";
import { i18n } from "@/i18n";
import { useBreakpoint, useTheme } from "@/theme";

import type { ReservationItem } from "./api";
import { NewReservationForm } from "./NewReservationForm";
import { useIsOnline } from "./useIsOnline";

/**
 * `/reservations/new`: a full-height screen with a back arrow below 1024 px, a centred dialog in a
 * transparent `Modal` from 1024 px (`useModalDialog`: one named dialog on the web, Esc, focus in
 * and back to the opener, like the reservation detail). The route is a `transparentModal` stack
 * screen, so Oggi stays mounted behind it. Loads the lookups the form needs, then shows it.
 */
export function NewReservationScreen() {
  const { t } = useTranslation("reservations", { i18n });
  const { t: tc } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const router = useRouter();
  const online = useIsOnline();
  const wide = useBreakpoint() === "expanded";
  const isWeb = Platform.OS === "web";

  const shifts = useShifts();
  const areas = useAreas();
  const tables = useTables();
  const restaurant = useRestaurant();

  const closed = useRef(false);
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  const onSaved = useCallback(
    (item: ReservationItem) => {
      closed.current = true;
      router.replace({ pathname: "/reservations/[code]", params: { code: item.code } });
    },
    [router],
  );

  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.gutterSm,
      paddingHorizontal: spacing.gutterSm,
      paddingVertical: spacing.gutterSm,
      borderBottomWidth: 1,
      borderBottomColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
    },
    dialogHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.gutterLg,
      paddingVertical: spacing.gutterMd,
      borderBottomWidth: 1,
      borderBottomColor: colors.outlineVariant,
    },
    title: { ...typography.headlineMd, color: colors.onSurface },
    iconButton: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.default,
    },
    state: { padding: spacing.gutterMd },
    root: {
      ...StyleSheet.absoluteFill,
      zIndex: 1000,
      ...(isWeb ? ({ position: "fixed" } as unknown as ViewStyle) : null),
    },
    frame: {
      ...StyleSheet.absoluteFill,
      justifyContent: "center",
      alignItems: "center",
      padding: spacing.gutterLg,
    },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
    dialog: {
      width: "100%",
      maxWidth: sizes.compactContentMaxWidth,
      maxHeight: "100%",
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLow,
      overflow: "hidden",
    },
  });

  const lookups = [shifts, areas, tables, restaurant];
  const failed = lookups.find((query) => query.isError);
  const ready =
    shifts.data !== undefined &&
    areas.data !== undefined &&
    tables.data !== undefined &&
    restaurant.data !== undefined;
  let body;
  if (failed !== undefined) {
    body = (
      <View style={styles.state}>
        <ErrorState
          traceId={traceIdOf(failed.error)}
          onRetry={() => {
            for (const query of lookups) if (query.isError) void query.refetch();
          }}
        />
      </View>
    );
  } else if (!ready) {
    body = (
      <View style={styles.state}>
        <LoadingState />
      </View>
    );
  } else {
    body = (
      <NewReservationForm
        shifts={shifts.data}
        areas={areas.data}
        tables={tables.data}
        timezone={restaurant.data.timezone}
        defaultLocale={restaurant.data.defaultLocale}
        onSaved={onSaved}
        onCancel={wide ? close : undefined}
      />
    );
  }
  // The form shows the banner itself.
  const banner = ready && failed === undefined ? null : <OfflineBanner offline={!online} />;

  const { modalProps, panelProps } = useModalDialog({ title: t("new.title"), onClose: close });

  if (!wide) {
    return (
      <View testID="new-reservation-screen" style={styles.screen}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("new.back")}
            onPress={close}
            style={styles.iconButton}
          >
            <Icon name="arrow_back" color={colors.onSurface} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            {t("new.title")}
          </Text>
        </View>
        {banner}
        {body}
      </View>
    );
  }

  return (
    <Modal
      transparent
      animationType="none"
      {...modalProps}
      supportedOrientations={["portrait", "landscape"]}
    >
      <View accessibilityViewIsModal style={styles.root}>
        <Pressable
          testID="new-reservation-scrim"
          accessible={false}
          onPress={close}
          style={styles.scrim}
        />
        {/* The dialog is aria-modal: the scrim must not be its sibling or it counts as hidden. */}
        <View pointerEvents="box-none" style={styles.frame}>
          <View testID="new-reservation-dialog" {...panelProps} style={styles.dialog}>
            <View style={styles.dialogHeader}>
              <Text accessibilityRole="header" style={styles.title}>
                {t("new.title")}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tc("sheet.close")}
                onPress={close}
                style={styles.iconButton}
              >
                <Icon name="close" color={colors.onSurface} />
              </Pressable>
            </View>
            {banner}
            {body}
          </View>
        </View>
      </View>
    </Modal>
  );
}

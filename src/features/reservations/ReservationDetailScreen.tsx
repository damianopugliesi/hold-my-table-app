import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ModalProps, ViewProps, ViewStyle } from "react-native";

import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { LoadingState } from "@/components/LoadingState";
import { OfflineBanner } from "@/components/OfflineBanner";
import { useRestaurant } from "@/features/settings/api";
import { ApiProblemError, traceIdOf } from "@/features/setup/apiProblem";
import { DASHBOARD_KEY, type Dashboard } from "@/features/today/api";
import { i18n } from "@/i18n";
import { useBreakpoint, useTheme } from "@/theme";

import { useReservationByCode } from "./api";
import { ReservationDetail } from "./ReservationDetail";
import { useIsOnline } from "./useIsOnline";

type WebProps = {
  accessible?: boolean;
  role?: string;
  tabIndex?: number;
  "aria-modal"?: boolean;
  "aria-label"?: string;
};
type Focusable = { focus?: () => void };
type DomNode = { getAttribute?: (name: string) => string | null };

const webDocument = () =>
  (Platform.OS === "web" && typeof document !== "undefined" ? document : undefined) as
    (Document & { activeElement: Focusable | null }) | undefined;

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
  const panelRef = useRef<Focusable | null>(null);
  // See FormSheet: in a browser react-native-web's Modal wrapper is the one named dialog.
  const [wrapperIsDialog, setWrapperIsDialog] = useState(false);
  const modalRef = useCallback((node: unknown) => {
    setWrapperIsDialog(typeof (node as DomNode | null)?.getAttribute === "function");
  }, []);

  const closed = useRef(false);
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
  // True while an action confirmation is open: its own Esc handler closes it, not the detail.
  const confirming = useRef(false);
  const onConfirmingChange = useCallback((open: boolean) => {
    confirming.current = open;
  }, []);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    const doc = webDocument();
    if (doc === undefined) return;
    const opener = doc.activeElement;
    panelRef.current?.focus?.();
    const onKey = (event: Event) => {
      // This listener runs before the confirmation's own: the flag is still set when it closes.
      if ((event as KeyboardEvent).key === "Escape" && !confirming.current) closeRef.current();
    };
    doc.addEventListener("keydown", onKey);
    return () => {
      doc.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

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
          onConfirmingChange={onConfirmingChange}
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

  const title = t("detail.title");
  const panelWeb: WebProps = isWeb
    ? wrapperIsDialog
      ? { tabIndex: -1 }
      : { accessible: true, role: "dialog", "aria-modal": true, "aria-label": title, tabIndex: -1 }
    : {};
  const modalWeb = (isWeb ? { "aria-label": title } : {}) as ModalProps;

  return (
    // Esc is handled by the keydown listener on the web (react-native-web's Modal would add a
    // second close on keyup); the native back button goes through onRequestClose.
    <Modal
      ref={modalRef}
      transparent
      animationType="none"
      {...modalWeb}
      onRequestClose={isWeb ? undefined : close}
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
          ref={(node) => {
            panelRef.current = node as unknown as Focusable | null;
          }}
          accessibilityLabel={wrapperIsDialog ? undefined : title}
          style={styles.surface}
          {...(panelWeb as ViewProps)}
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

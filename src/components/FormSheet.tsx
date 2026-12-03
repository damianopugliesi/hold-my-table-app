import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ModalProps, ViewProps, ViewStyle } from "react-native";
import { useTranslation } from "react-i18next";

import { Icon } from "@/components/Icon";
import { i18n } from "@/i18n";
import { useBreakpoint, useTheme } from "@/theme";

type Props = {
  title: string;
  onClose: () => void;
  /** Sticky actions area under the content (buttons). */
  actions?: ReactNode;
  children: ReactNode;
};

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
 * Edit form container, mounted only while open: bottom sheet below 1024 px, centred dialog from
 * 1024 px. Scrim, close button and Esc close it; focus moves in and returns to the opener.
 * Rendered in a transparent `Modal`, so it covers the whole app (tab bar included) on every
 * platform; on the web react-native-web portals it to `body` (a sheet inside the screen would
 * be trapped in that screen's stacking context and the tab bar would paint over it).
 */
export function FormSheet({ title, onClose, actions, children }: Props) {
  const { t } = useTranslation("common", { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();
  const isWeb = Platform.OS === "web";
  const breakpoint = useBreakpoint();
  const dialog = breakpoint === "expanded";
  const panelRef = useRef<Focusable | null>(null);
  // Web in a browser: react-native-web's Modal puts its own role="dialog" on a DOM wrapper. That
  // wrapper is then the one named dialog and the panel is a plain focus target, so the
  // accessibility tree holds a single dialog (ADR 007). Where the Modal is not a DOM node (Jest's
  // mock) the panel stays the dialog.
  const [wrapperIsDialog, setWrapperIsDialog] = useState(false);
  const modalRef = useCallback((node: unknown) => {
    setWrapperIsDialog(typeof (node as DomNode | null)?.getAttribute === "function");
  }, []);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const doc = webDocument();
    if (doc === undefined) return;
    const opener = doc.activeElement;
    panelRef.current?.focus?.();
    const onKey = (event: Event) => {
      if ((event as KeyboardEvent).key === "Escape") onCloseRef.current();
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
      justifyContent: dialog ? "center" : "flex-end",
      alignItems: dialog ? "center" : "stretch",
      ...(isWeb ? ({ position: "fixed" } as unknown as ViewStyle) : null),
    },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
    panel: {
      backgroundColor: colors.surfaceContainerLowest,
      maxHeight: "90%",
      overflow: "hidden",
      ...(dialog
        ? {
            width: "100%",
            maxWidth: sizes.compactContentMaxWidth,
            borderRadius: radii.lg,
          }
        : { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl }),
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.gutterSm,
      paddingLeft: spacing.gutterMd,
      paddingRight: spacing.gutterSm,
      paddingTop: spacing.gutterSm,
    },
    title: { ...typography.headlineSm, color: colors.onSurface, flexShrink: 1 },
    close: {
      width: sizes.touchTarget,
      height: sizes.touchTarget,
      alignItems: "center",
      justifyContent: "center",
    },
    body: { padding: spacing.gutterMd, gap: spacing.gutterMd },
    actions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: spacing.gutterSm,
      padding: spacing.gutterMd,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.outlineVariant,
      backgroundColor: colors.surfaceContainerLowest,
    },
  });

  const panelWeb: WebProps = isWeb
    ? wrapperIsDialog
      ? { tabIndex: -1 }
      : {
          accessible: true,
          role: "dialog",
          "aria-modal": true,
          "aria-label": title,
          tabIndex: -1,
        }
    : {};
  // Read by react-native-web's ModalContent (it spreads unknown props on its wrapper).
  const modalWeb = (isWeb ? { "aria-label": title } : {}) as ModalProps;

  return (
    // Web: Esc is handled by the keydown listener above; react-native-web's Modal also closes on
    // keyup Esc through onRequestClose, which would be a second close, so only native gets it
    // (Android back button).
    <Modal
      ref={modalRef}
      transparent
      animationType="none"
      {...modalWeb}
      onRequestClose={isWeb ? undefined : onClose}
      supportedOrientations={["portrait", "landscape"]}
    >
      <View testID="form-sheet" accessibilityViewIsModal style={styles.root}>
        <Pressable
          testID="form-sheet-scrim"
          accessible={false}
          onPress={onClose}
          style={styles.scrim}
        />
        <View
          testID={dialog ? "form-sheet-dialog" : "form-sheet-bottom"}
          ref={(node) => {
            panelRef.current = node as unknown as Focusable | null;
          }}
          accessibilityLabel={wrapperIsDialog ? undefined : title}
          style={styles.panel}
          {...(panelWeb as ViewProps)}
        >
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("sheet.close")}
              onPress={onClose}
              style={styles.close}
            >
              <Icon name="close" color={colors.onSurfaceVariant} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {actions === undefined ? null : <View style={styles.actions}>{actions}</View>}
        </View>
      </View>
    </Modal>
  );
}

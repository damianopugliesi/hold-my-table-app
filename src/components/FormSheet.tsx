import type { ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ViewStyle } from "react-native";
import { useTranslation } from "react-i18next";

import { Icon } from "@/components/Icon";
import { useModalDialog } from "@/components/useModalDialog";
import { i18n } from "@/i18n";
import { useBreakpoint, useTheme } from "@/theme";

type Props = {
  title: string;
  onClose: () => void;
  /** Sticky actions area under the content (buttons). */
  actions?: ReactNode;
  children: ReactNode;
};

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
  const { modalProps, panelProps } = useModalDialog({ title, onClose });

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

  return (
    <Modal
      transparent
      animationType="none"
      {...modalProps}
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
          {...panelProps}
          style={styles.panel}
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

import { MaterialIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { i18n } from '@/i18n';
import { useTheme } from '@/theme';

/** Tells staff users that only the owner can edit the current screen. */
export function ReadOnlyNotice() {
  const { t } = useTranslation('common', { i18n });
  const { colors, typography, spacing, radii, sizes } = useTheme();

  const styles = StyleSheet.create({
    root: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.gutterSm,
      padding: spacing.gutterSm2,
      borderRadius: radii.default,
      backgroundColor: colors.secondaryContainer,
    },
    text: { ...typography.bodyMd, color: colors.onSecondaryContainer, flexShrink: 1 },
  });

  return (
    <View style={styles.root}>
      <MaterialIcons
        name="lock"
        size={sizes.iconSm}
        color={colors.onSecondaryContainer}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text style={styles.text}>{t('state.readOnly')}</Text>
    </View>
  );
}

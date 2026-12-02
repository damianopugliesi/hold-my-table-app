import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { i18n } from '@/i18n';
import { useTheme } from '@/theme';

type Props = { offline: boolean };

/** Persistent banner shown while offline; the network state is owned by the caller. */
export function OfflineBanner({ offline }: Props) {
  const { t } = useTranslation('common', { i18n });
  const { colors, typography, spacing } = useTheme();

  if (!offline) return null;

  const styles = StyleSheet.create({
    root: {
      backgroundColor: colors.inverseSurface,
      paddingVertical: spacing.gutterSm,
      paddingHorizontal: spacing.pageMarginMobile,
    },
    text: { ...typography.labelLg, color: colors.inverseOnSurface },
  });

  return (
    <View accessible accessibilityRole="alert" style={styles.root}>
      <Text style={styles.text}>{t('state.offline')}</Text>
    </View>
  );
}

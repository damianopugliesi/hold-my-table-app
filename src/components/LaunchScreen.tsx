import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { i18n } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * Full-screen launch view. Uses system fonts on purpose: it is also shown while the bundled
 * fonts load or when they fail to load.
 */
export function LaunchScreen() {
  const { t } = useTranslation('common', { i18n });
  const { colors, typography } = useTheme();

  const styles = StyleSheet.create({
    root: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    name: {
      fontSize: typography.headlineLg.fontSize,
      lineHeight: typography.headlineLg.lineHeight,
      fontWeight: '600',
      color: colors.primary,
    },
  });

  return (
    <View accessible accessibilityLabel={t('launch.label')} style={styles.root}>
      <Text style={styles.name}>{t('launch.appName')}</Text>
    </View>
  );
}

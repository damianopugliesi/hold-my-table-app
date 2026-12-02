import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { i18n } from '@/i18n';
import { useTheme } from '@/theme';

type Props = { onRetry: () => void; traceId?: string };

/** Generic error with a "retry" button and an optional trace id the user can quote. */
export function ErrorState({ onRetry, traceId }: Props) {
  const { t } = useTranslation('common', { i18n });
  const { colors, typography, spacing, sizes, radii } = useTheme();

  const styles = StyleSheet.create({
    root: { alignItems: 'center', padding: spacing.pageMarginMobile, gap: spacing.gutterMd },
    message: { ...typography.bodyLg, color: colors.onSurface, textAlign: 'center' },
    trace: { ...typography.monoSm, color: colors.onSurfaceVariant, textAlign: 'center' },
    button: {
      minHeight: sizes.touchTarget,
      minWidth: sizes.touchTarget,
      paddingHorizontal: spacing.gutterLg,
      borderRadius: radii.default,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { ...typography.labelLg, color: colors.onPrimary },
  });

  return (
    <View style={styles.root}>
      <Text style={styles.message}>{t('state.error')}</Text>
      {traceId ? (
        <Text style={styles.trace}>{`${t('state.traceId')}: ${traceId}`}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('state.retry')}
        onPress={onRetry}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{t('state.retry')}</Text>
      </Pressable>
    </View>
  );
}

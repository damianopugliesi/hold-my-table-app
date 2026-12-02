import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

type Props = { title: string };

/** Route placeholder: shows the (already translated) title until the real screen exists. */
export function PlaceholderScreen({ title }: Props) {
  const { colors, typography, spacing } = useTheme();

  const styles = StyleSheet.create({
    root: { flex: 1, padding: spacing.pageMarginMobile, backgroundColor: colors.background },
    title: { ...typography.headlineMd, color: colors.onBackground },
  });

  return (
    <View style={styles.root}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
    </View>
  );
}

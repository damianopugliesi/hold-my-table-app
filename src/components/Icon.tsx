import { createIconSet } from '@expo/vector-icons';

import glyphMap from '@/assets/icons/materialSymbolsOutlined.glyphMap.json';
import { useTheme } from '@/theme';

const MaterialSymbol = createIconSet(
  glyphMap,
  'MaterialSymbolsOutlined',
  require('@expo-google-fonts/material-symbols-outlined/400Regular/MaterialSymbolsOutlined_400Regular.ttf'),
);

export type IconName = keyof typeof glyphMap;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  testID?: string;
};

/** Decorative Material Symbols Outlined glyph: hidden from assistive tech and not focusable. */
export function Icon({ name, size, color, testID }: Props) {
  const { sizes } = useTheme();
  return (
    <MaterialSymbol
      name={name}
      size={size ?? sizes.iconMd}
      color={color}
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

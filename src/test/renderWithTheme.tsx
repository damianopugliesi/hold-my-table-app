import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Appearance } from 'react-native';

import { ThemeProvider } from '../theme';

/**
 * Renders `ui` inside ThemeProvider with the system colour scheme forced to `scheme`.
 * The Appearance spy is restored by jest restoreMocks / the caller's afterEach.
 */
export async function renderWithTheme(ui: ReactElement, scheme: 'light' | 'dark' = 'light') {
  jest.spyOn(Appearance, 'getColorScheme').mockReturnValue(scheme);
  // wrapper (not an inline element) so that rerender() keeps the provider.
  return render(ui, { wrapper: ThemeProvider });
}

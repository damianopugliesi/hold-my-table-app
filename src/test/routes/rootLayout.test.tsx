/**
 * Task 01-05: app/_layout.tsx (root layout).
 *
 * Why this file lives in src/test/routes and not next to the source: a `*.test.tsx` inside
 * `app/` would be picked up by Expo Router as a route.
 *
 * Assumed behaviour of `app/_layout.tsx` (default export `RootLayout`):
 *  - loads the fonts with `useFonts` from `expo-font` (called with a map that contains the six
 *    family names of src/theme/tokens.ts);
 *  - while `useFonts` reports not loaded it renders only the launch state: NO route content
 *    (the launch state may be `null` or a splash view without text from the routes);
 *  - once loaded it renders `<Slot/>`/children inside ThemeProvider, an I18nextProvider bound
 *    to `@/i18n` and a TanStack QueryClientProvider (from `createQueryClient()`).
 *
 * Mocking note: `expo-font` is mocked at module boundary. It is a native font loader, not an
 * API hook or server data, so this does not break the "never mock hooks, mock the network"
 * rule. The mock is the only way to control "fonts not yet loaded" deterministically.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Text } from 'react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';

import RootLayout from '../../../app/_layout';

const mockUseFonts = jest.fn();
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: (...args: unknown[]) => mockUseFonts(...args),
}));

function Home() {
  const { t } = useTranslation('common');
  const theme = useTheme();
  const client = useQueryClient();
  return (
    <>
      <Text>{t('nav.today')}</Text>
      <Text>{`scheme:${theme.scheme}`}</Text>
      <Text>{`queryClient:${client ? 'ok' : 'missing'}`}</Text>
    </>
  );
}

const routes = { _layout: RootLayout, index: Home };

describe('RootLayout', () => {
  beforeEach(() => mockUseFonts.mockReset());

  it('requests every font family used by the theme tokens', async () => {
    mockUseFonts.mockReturnValue([true, null]);

    await renderRouter(routes, { initialUrl: '/' });

    const map = mockUseFonts.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(map)).toEqual(
      expect.arrayContaining([
        'Alata_400Regular',
        'InstrumentSans_400Regular',
        'InstrumentSans_500Medium',
        'InstrumentSans_600SemiBold',
        'SplineSansMono_500Medium',
        'SplineSansMono_600SemiBold',
      ]),
    );
  });

  it('renders no route content until the fonts are loaded', async () => {
    mockUseFonts.mockReturnValue([false, null]);

    await renderRouter(routes, { initialUrl: '/' });

    expect(screen.queryByText('Oggi')).toBeNull();
    expect(screen.queryByText(/scheme:/)).toBeNull();
  });

  it('renders the route with theme, i18n and query client once the fonts are loaded', async () => {
    mockUseFonts.mockReturnValue([true, null]);

    await renderRouter(routes, { initialUrl: '/' });

    expect(screen.getByText('Oggi')).toBeTruthy();
    expect(screen.getByText(/scheme:(light|dark)/)).toBeTruthy();
    expect(screen.getByText('queryClient:ok')).toBeTruthy();
  });
});

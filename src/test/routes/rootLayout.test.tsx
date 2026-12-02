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
 * Task 02-03 additions: inside QueryClientProvider the layout mounts `SessionProvider` and
 * `SessionGate` (src/features/auth). The silent refresh runs on load (MSW handler below):
 *  - `checking`: the launch screen (`LaunchScreen`, accessibilityLabel `common:launch.label`) is
 *    shown and NO route content (neither Home nor the login route) is rendered;
 *  - refresh 200 / 401: the route renders (no redirects yet, 02-04);
 *  - network error: offline screen with "Riprova", which repeats the refresh;
 *  - `useFonts` returning `[false, error]` does not block: the launch screen is not kept
 *    forever, the bootstrap runs and the routes render with fallback fonts.
 * While fonts are still loading (`[false, null]`) the launch screen is shown.
 *
 * Mocking note: `expo-font` is mocked at module boundary. It is a native font loader, not an
 * API hook or server data, so this does not break the "never mock hooks, mock the network"
 * rule. The mock is the only way to control "fonts not yet loaded" deterministically.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Text } from 'react-native';
import { fireEvent, act } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import * as fs from 'fs';
import { HttpResponse, http as mswHttp } from 'msw';
import * as path from 'path';
import { useTranslation } from 'react-i18next';

import { tokenStore } from '@/features/auth/tokenStore';
import { server } from '@/test/server';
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

function Login() {
  return <Text>LOGIN FORM</Text>;
}

const routes = { _layout: RootLayout, index: Home, login: Login };

const REFRESH_URL = 'http://localhost:8080/api/v1/manager/auth/refresh';
const launchLabel =
  (
    JSON.parse(
      fs.readFileSync(
        path.join(__dirname, '..', '..', 'i18n', 'locales', 'it', 'common.json'),
        'utf8',
      ),
    ) as { launch?: { label?: string } }
  ).launch?.label ?? '__missing launch.label__';

let refreshCalls = 0;

function mockRefresh(resolver: () => Response | Promise<Response>) {
  server.use(
    mswHttp.post(REFRESH_URL, () => {
      refreshCalls += 1;
      return resolver();
    }),
  );
}

const ok = () => HttpResponse.json({ accessToken: 'a', tokenType: 'Bearer', expiresIn: 900 });
const unauthorized = () =>
  HttpResponse.json(
    { type: 'about:blank', title: 'x', status: 401, code: 'TOKEN_EXPIRED', traceId: 't' },
    { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
  );

describe('RootLayout', () => {
  beforeEach(() => {
    mockUseFonts.mockReset();
    refreshCalls = 0;
    tokenStore.clear('logout');
    mockRefresh(ok);
  });
  afterEach(() => tokenStore.clear('logout'));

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

    // The route appears once the session bootstrap (refresh) has answered.
    expect(await screen.findByText('Oggi')).toBeTruthy();
    expect(screen.getByText(/scheme:(light|dark)/)).toBeTruthy();
    expect(screen.getByText('queryClient:ok')).toBeTruthy();
  });
});

describe('RootLayout session bootstrap (task 02-03)', () => {
  beforeEach(() => {
    mockUseFonts.mockReset();
    mockUseFonts.mockReturnValue([true, null]);
    refreshCalls = 0;
    tokenStore.clear('logout');
  });
  afterEach(() => tokenStore.clear('logout'));

  it('shows the launch screen, never the Login form, until the refresh answers', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockRefresh(async () => {
      await gate;
      return unauthorized();
    });

    await renderRouter(routes, { initialUrl: '/login' });

    expect(screen.getByLabelText(launchLabel)).toBeTruthy();
    expect(screen.queryByText('LOGIN FORM')).toBeNull();
    expect(screen.queryByText('Oggi')).toBeNull();

    await act(async () => release());

    expect(await screen.findByText('LOGIN FORM')).toBeTruthy();
    expect(screen.queryByLabelText(launchLabel)).toBeNull();
  });

  it('refresh 200 renders the route', async () => {
    mockRefresh(ok);
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Oggi')).toBeTruthy();
    expect(screen.queryByLabelText(launchLabel)).toBeNull();
    expect(refreshCalls).toBe(1);
  });

  it('refresh 401 renders the route (guards come in 02-04)', async () => {
    mockRefresh(unauthorized);
    await renderRouter(routes, { initialUrl: '/login' });
    expect(await screen.findByText('LOGIN FORM')).toBeTruthy();
  });

  it('network error shows the offline screen; Riprova repeats the refresh', async () => {
    mockRefresh(() => HttpResponse.error());
    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByRole('button', { name: 'Riprova' })).toBeTruthy();
    expect(screen.queryByText('Oggi')).toBeNull();
    const before = refreshCalls;

    mockRefresh(ok);
    fireEvent.press(screen.getByRole('button', { name: 'Riprova' }));

    expect(await screen.findByText('Oggi')).toBeTruthy();
    expect(refreshCalls).toBe(before + 1);
  });

  it('shows the launch screen while the fonts are still loading', async () => {
    mockUseFonts.mockReturnValue([false, null]);
    mockRefresh(ok);

    await renderRouter(routes, { initialUrl: '/' });

    expect(screen.getByLabelText(launchLabel)).toBeTruthy();
    expect(screen.queryByText('Oggi')).toBeNull();
  });

  it('a useFonts error does not block the app: bootstrap runs and the route renders', async () => {
    mockUseFonts.mockReturnValue([false, new Error('font load failed')]);
    mockRefresh(ok);

    await renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Oggi')).toBeTruthy();
    expect(screen.queryByLabelText(launchLabel)).toBeNull();
    expect(refreshCalls).toBe(1);
  });
});

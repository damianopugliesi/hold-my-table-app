/**
 * Task 01-04. Assumed API of './LoadingState':
 *
 *   <LoadingState />   no required props; optional testID passthrough is not needed.
 *   - Root element has accessibilityLabel = i18n common:state.loading ("Caricamento in corso")
 *     so screen readers announce it; role "progressbar" (accessibilityRole).
 *   - Renders skeleton blocks, each with testID "loading-skeleton" (at least one), whose
 *     flattened style has a numeric `opacity`.
 *   - Animation (pulsing opacity) is allowed only when AccessibilityInfo.isReduceMotionEnabled()
 *     resolves false. When reduce motion is on (initial value or via the "reduceMotionChanged"
 *     event) the skeleton opacity must stay constant over time.
 */
import { act, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { renderWithTheme } from '../test/renderWithTheme';
import { LoadingState } from './LoadingState';

type ReduceListener = (enabled: boolean) => void;
let reduceListeners: ReduceListener[];

function mockReduceMotion(enabled: boolean) {
  reduceListeners = [];
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
    name: string,
    l: ReduceListener,
  ) => {
    if (name === 'reduceMotionChanged') reduceListeners.push(l);
    return { remove: jest.fn() };
  }) as never);
}

function opacities() {
  return screen
    .getAllByTestId('loading-skeleton')
    .map((n) => StyleSheet.flatten(n.props.style)?.opacity);
}

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('LoadingState', () => {
  it('is announced to screen readers with the Italian loading label', async () => {
    await renderWithTheme(<LoadingState />);
    const el = screen.getByLabelText('Caricamento in corso');
    expect(el.props.accessibilityRole).toBe('progressbar');
  });

  it('renders skeleton placeholders', async () => {
    await renderWithTheme(<LoadingState />);
    expect(screen.getAllByTestId('loading-skeleton').length).toBeGreaterThan(0);
  });

  it('does not animate when reduced motion is on', async () => {
    mockReduceMotion(true);
    await renderWithTheme(<LoadingState />);
    const before = opacities();
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(opacities()).toEqual(before);
  });

  it('stops animating when reduced motion is switched on at run time', async () => {
    await renderWithTheme(<LoadingState />);
    await act(async () => {
      reduceListeners.forEach((l) => l(true));
    });
    const before = opacities();
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(opacities()).toEqual(before);
  });

  it.each(['light', 'dark'] as const)('renders in the %s scheme', async (scheme) => {
    await renderWithTheme(<LoadingState />, scheme);
    expect(screen.getByLabelText('Caricamento in corso')).toBeOnTheScreen();
  });
});

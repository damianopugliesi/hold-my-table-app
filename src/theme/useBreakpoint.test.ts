/**
 * Task 01-02. Assumed public API, imported from './index':
 *
 *   type Breakpoint = 'compact' | 'expanded'
 *   useBreakpoint(): Breakpoint
 *     'compact'  when the window width is < 1024
 *     'expanded' when the window width is >= 1024
 *   Based on the window width (React Native useWindowDimensions), so it re-renders when the
 *   window is resized. It must work without a ThemeProvider.
 *
 * Window size is simulated with Dimensions.set (which emits the 'change' event).
 */
import { act, renderHook } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { useBreakpoint } from './index';

async function setWidth(width: number, height = 800) {
  await act(async () => {
    Dimensions.set({
      window: { width, height, scale: 1, fontScale: 1 },
      screen: { width, height, scale: 1, fontScale: 1 },
    });
  });
}

describe('useBreakpoint', () => {
  it('returns compact at 1023 px', async () => {
    await setWidth(1023);
    const { result } = await renderHook(() => useBreakpoint());
    expect(result.current).toBe('compact');
  });

  it('returns expanded at 1024 px', async () => {
    await setWidth(1024);
    const { result } = await renderHook(() => useBreakpoint());
    expect(result.current).toBe('expanded');
  });

  it('returns compact for a phone width and expanded for a wide desktop', async () => {
    await setWidth(390);
    expect((await renderHook(() => useBreakpoint())).result.current).toBe('compact');
    await setWidth(1920);
    expect((await renderHook(() => useBreakpoint())).result.current).toBe('expanded');
  });

  it('updates on window resize across the threshold, in both directions', async () => {
    await setWidth(800);
    const { result } = await renderHook(() => useBreakpoint());
    expect(result.current).toBe('compact');

    await setWidth(1024);
    expect(result.current).toBe('expanded');

    await setWidth(1023);
    expect(result.current).toBe('compact');

    await setWidth(1400);
    expect(result.current).toBe('expanded');
  });
});

/**
 * Task 01-04. Assumed API of './ReadOnlyNotice':
 *
 *   <ReadOnlyNotice />   no props; shows i18n common:state.readOnly ("Solo il titolare può modificare").
 *   Not interactive (no buttons).
 */
import { screen } from '@testing-library/react-native';

import { renderWithTheme } from '../test/renderWithTheme';
import { ReadOnlyNotice } from './ReadOnlyNotice';

afterEach(() => jest.restoreAllMocks());

describe('ReadOnlyNotice', () => {
  it('shows the read-only text from design review B6', async () => {
    await renderWithTheme(<ReadOnlyNotice />);
    expect(screen.getByText('Solo il titolare può modificare')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each(['light', 'dark'] as const)('renders in the %s scheme', async (scheme) => {
    await renderWithTheme(<ReadOnlyNotice />, scheme);
    expect(screen.getByText('Solo il titolare può modificare')).toBeOnTheScreen();
  });
});

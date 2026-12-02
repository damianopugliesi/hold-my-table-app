import { render, screen } from '@testing-library/react-native';

import Index from '../../app/index';

describe('app entry', () => {
  it('renders the placeholder screen', async () => {
    await render(<Index />);

    expect(screen.getByText('Hold My Table')).toBeTruthy();
  });
});

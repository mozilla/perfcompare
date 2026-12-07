import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';

import PerfCompareHeader from '../../components/Shared/PerfCompareHeader';
import { Strings } from '../../resources/Strings';
import { render } from '../utils/test-utils';

expect.extend(toHaveNoViolations);

const navLinks = ['docs', 'source', 'contact', 'bugs'] as const;

describe('PerfCompareHeader', () => {
  it.each([
    ['home', true],
    ['results', false],
  ])('renders the title and nav links on the %s page', (_, isHome) => {
    render(<PerfCompareHeader isHome={isHome} />);

    expect(
      screen.getByRole('heading', { name: Strings.components.header.title }),
    ).toBeInTheDocument();
    for (const link of navLinks) {
      expect(
        screen.getByRole('link', {
          name: Strings.components[link].linkText,
        }),
      ).toBeInTheDocument();
    }
  });

  it('shows the tagline but no Learn more button on the home page', () => {
    render(<PerfCompareHeader isHome />);

    expect(
      screen.getByText(Strings.components.header.tagline),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Learn more' }),
    ).not.toBeInTheDocument();
  });

  it('toggles dark mode with the switch', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<PerfCompareHeader />);

    const toggle = screen.getByRole('switch', { name: 'Dark mode switch' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
  });

  it.each([
    ['home', true],
    ['results', false],
  ])('has no a11y violations on the %s page', async (_, isHome) => {
    const { container } = render(<PerfCompareHeader isHome={isHome} />);
    jest.useRealTimers();
    expect(await axe(container)).toHaveNoViolations();
  });
});

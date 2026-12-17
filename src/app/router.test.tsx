import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import '@/i18n';
import { router } from './router';

vi.mock('@/pages/insight/open-world', () => ({ default: () => <h1>OpenWorld</h1> }));
vi.mock('@/pages/insight/open-landscape', () => ({ default: () => <h1>OpenLandscape</h1> }));

it('lets visitors navigate from OpenWorld to OpenLandscape without signing in', async () => {
  const session = createMemoryRouter(router.routes, { initialEntries: ['/insight/open-world'] });
  render(<RouterProvider router={session} />);

  await screen.findByRole('heading', { name: 'OpenWorld' });
  const link = screen.getByRole('link', { name: 'OpenLandscape' });
  expect(link).toHaveAttribute('href', '/insight/open-landscape');
  fireEvent.click(link);
  expect(await screen.findByRole('heading', { name: 'OpenLandscape' })).toBeVisible();
});

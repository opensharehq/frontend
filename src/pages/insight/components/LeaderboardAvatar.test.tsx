import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LeaderboardAvatar } from './LeaderboardAvatar';

describe('LeaderboardAvatar', () => {
  it('renders non-flag logos on a muted slate backdrop in light mode and a lighter one in dark mode', () => {
    render(<LeaderboardAvatar avatar="https://example.com/logo.png" displayName="CANN" />);
    const img = screen.getByAltText('CANN');
    expect(img).toHaveClass('bg-slate-200', '[.dark_&]:bg-slate-100');
  });

  it('keeps flagcdn avatars on the existing slate backdrop', () => {
    render(
      <LeaderboardAvatar avatar="https://flagcdn.com/w80/cn.png" displayName="中国" />,
    );
    const img = screen.getByAltText('中国');
    expect(img).toHaveClass('bg-[#334155]');
    expect(img).not.toHaveClass('bg-slate-200');
    expect(img).not.toHaveClass('[.dark_&]:bg-slate-100');
  });
});

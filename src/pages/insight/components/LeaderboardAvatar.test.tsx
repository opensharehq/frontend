import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LeaderboardAvatar } from './LeaderboardAvatar';

describe('LeaderboardAvatar', () => {
  it('renders non-flag logos on a light backdrop so dark logos stay visible', () => {
    render(<LeaderboardAvatar avatar="https://example.com/logo.png" displayName="CANN" />);
    const img = screen.getByAltText('CANN');
    expect(img.className).toContain('bg-slate-100');
  });

  it('keeps flagcdn avatars on the existing slate backdrop', () => {
    render(
      <LeaderboardAvatar avatar="https://flagcdn.com/w80/cn.png" displayName="中国" />,
    );
    const img = screen.getByAltText('中国');
    expect(img.className).toContain('bg-[#334155]');
    expect(img.className).not.toContain('bg-slate-100');
  });
});

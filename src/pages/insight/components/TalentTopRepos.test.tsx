import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TalentTopRepos } from './TalentTopRepos';

const repos = [{ repoId: 9709354, repoName: 'atomgit_atomcode/atomcode', openrank: 80.2 }];

describe('TalentTopRepos', () => {
  it.each([
    ['atomgit', 'https://atomgit.com', '.png'],
    ['github', 'https://github.com', '.png?size=32'],
  ])('uses the %s developer platform for repository avatars and links', (platform, origin, avatarSuffix) => {
    render(<TalentTopRepos platform={platform} repos={repos} />);

    expect(screen.getByRole('img', { name: 'atomgit_atomcode' })).toHaveAttribute(
      'src', `${origin}/atomgit_atomcode${avatarSuffix}`,
    );
    expect(screen.getByRole('link', { name: 'atomgit_atomcode/atomcode' })).toHaveAttribute(
      'href', `${origin}/atomgit_atomcode/atomcode`,
    );
  });

  it('shows the owner initial if the avatar cannot be loaded', () => {
    render(<TalentTopRepos platform="atomgit" repos={repos} />);

    fireEvent.error(screen.getByRole('img', { name: 'atomgit_atomcode' }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });
});

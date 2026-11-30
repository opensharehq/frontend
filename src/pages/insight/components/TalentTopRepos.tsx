import { getRepoUrlByPlatform, inferDeveloperAvatarUrl, normalizeRepoPlatform } from '../domain/repoPlatform';
import type { OpenRankRepoContribution } from '../types/talent';
import { LeaderboardAvatar } from './LeaderboardAvatar';

type Props = {
  platform: string;
  repos: OpenRankRepoContribution[];
};

export function TalentTopRepos({ platform, repos }: Props) {
  const repoPlatform = normalizeRepoPlatform(platform) === 'atomgit' ? 'atomgit' : 'github';

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {repos.map((repo, idx) => {
        const owner = repo.repoName.split('/')[0];
        const avatar = inferDeveloperAvatarUrl(repoPlatform, owner);
        const avatarUrl = avatar && repoPlatform === 'github' ? `${avatar}?size=32` : avatar;
        const repoUrl = getRepoUrlByPlatform(repoPlatform, repo.repoName);

        return (
          <div
            key={repo.repoId}
            className="flex items-center gap-3 rounded-lg border border-border bg-background p-3"
          >
            <span className="w-6 flex-shrink-0 text-center text-xs font-bold text-muted-foreground">
              #{idx + 1}
            </span>
            <LeaderboardAvatar
              avatar={avatarUrl}
              displayName={owner}
              sizeClass="size-6 flex-shrink-0"
              circular
              bordered={false}
              loading="lazy"
            />
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 truncate text-sm text-foreground hover:text-primary hover:underline"
            >
              {repo.repoName}
            </a>
            <span className="flex-shrink-0 text-sm font-medium tabular-nums text-muted-foreground">
              {repo.openrank.toFixed(2)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

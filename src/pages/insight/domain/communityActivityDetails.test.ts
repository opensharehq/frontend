import { describe, expect, it } from 'vitest';
import { communityActivityActorKey, getCommunityActivityCounts } from './communityActivityDetails';

describe('getCommunityActivityCounts', () => {
  const githubActor = communityActivityActorKey('GitHub', '42')!;
  const atomgitActor = communityActivityActorKey('AtomGit', '42')!;
  const details = {
    '2026-10': [['old-login', 3, '42', 'GitHub', '1', '6', '7', '8', '9']],
    '2026-11': [
      ['renamed', 3, 42, 'github', '0', '2', '3', '4', '5'],
      ['renamed', 2, '42', 'GitHub', 0, 1, 2, 3, 4],
      ['other-platform', 2, '42', 'AtomGit', '2', '3', '4', null, '6'],
      ['', 5, '0', 'GitHub', '9', '9', '9', '9', '9'],
    ],
    '2026': [
      ['renamed', 3, '42', 'GitHub', '0', '2', '3', '4', '5'],
      ['old-login', 3, '42', 'GitHub', '1', '6', '7', '8', '9'],
    ],
    '2025-11': [['old-login', 2, '42', 'GitHub', '9', '9', '9', '9', '9']],
  };

  it('matches by platform and ID, sums repeated records, and preserves zero and missing counts', () => {
    const counts = getCommunityActivityCounts(details, '2026-11');
    expect(counts.size).toBe(2);
    expect(counts.get(githubActor)).toEqual({ openIssue: 0, issueComment: 3, openPull: 5, reviewComment: 7, mergedPull: 9 });
    expect(counts.get(atomgitActor)).toEqual({ openIssue: 2, issueComment: 3, openPull: 4, reviewComment: null, mergedPull: 6 });
  });

  it('sums repeated records from the selected year key', () => {
    const counts = getCommunityActivityCounts(details, '2026');
    expect(counts.get(githubActor)).toEqual({ openIssue: 1, issueComment: 8, openPull: 10, reviewComment: 12, mergedPull: 14 });
  });

  it('returns no activity for an uncovered month or a missing file', () => {
    expect(getCommunityActivityCounts(details, '2026-09').size).toBe(0);
    expect(getCommunityActivityCounts(null, '2026-11').size).toBe(0);
  });
});

import { normalizeRepoPlatform } from '../domain/repoPlatform';
import { TREND_DATA_BASE } from './constants';
import type { CommunityActivityDetailsFile } from '../domain/communityActivityDetails';
import type { CommunityOpenRankDetailsFile } from '../domain/communityOpenRankDetails';

async function fetchDetailsFile(path: string, signal?: AbortSignal): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${TREND_DATA_BASE}${path}`, signal ? { signal } : undefined);
    if (!res.ok) return null;
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    if (Object.keys(json).length === 0) return null;
    return json as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function fetchCommunityOpenRankDetails(labelId: string): Promise<CommunityOpenRankDetailsFile | null> {
  if (!labelId) return null;
  return fetchDetailsFile(`${labelId}/community_openrank_details.json`);
}

export async function fetchRepoCommunityOpenRankDetails(
  platform: unknown,
  repoName: string,
): Promise<CommunityOpenRankDetailsFile | null> {
  if (!repoName) return null;
  const p = normalizeRepoPlatform(platform || 'github');
  return fetchDetailsFile(`${p}/${repoName}/community_openrank_details.json`);
}

export function fetchCommunityActivityDetails(path: string, signal: AbortSignal): Promise<CommunityActivityDetailsFile | null> {
  return fetchDetailsFile(`${path}/activity_details.json`, signal);
}

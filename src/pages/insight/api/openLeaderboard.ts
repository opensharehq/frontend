import { DATA_BASE_URL } from './constants';
import { normalizeLeaderboardMeta } from '../domain/meta';
import type { LeaderboardDataFile, LeaderboardItem, LeaderboardMeta } from '../types/api';

function currentCacheHour(): number {
  return Math.floor(Date.now() / (60 * 60 * 1000));
}

export async function fetchLeaderboardMeta(): Promise<LeaderboardMeta> {
  const response = await fetch(`${DATA_BASE_URL}meta.json?hour=${currentCacheHour()}`);
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  const raw = await response.json();
  return normalizeLeaderboardMeta(raw);
}

export async function fetchLeaderboardData(
  dataUrl: string,
  updatedAt: LeaderboardMeta['updatedAt'],
): Promise<LeaderboardItem[]> {
  const url = new URL(dataUrl);
  url.searchParams.set('v', String(updatedAt ?? `hour-${currentCacheHour()}`));
  const response = await fetch(url.toString(), { cache: 'force-cache' });
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  const json = (await response.json()) as LeaderboardDataFile;
  return json.data || [];
}

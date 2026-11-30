// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchLeaderboardData, fetchLeaderboardMeta } from './openLeaderboard';

const metaUrl = 'https://selfoss.open-digger.cn/open_leaderboard/meta.json';
const dataUrl = 'https://selfoss.open-digger.cn/open_leaderboard/china/project/year/2026/data.json';
const firstHour = 498844;
const hourMs = 60 * 60 * 1000;

describe('OpenLeaderboard caching', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(firstHour * hourMs);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reuses the metadata URL until the next hour', async () => {
    const updatedAt = 1795700200759;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ updatedAt }));

    expect((await fetchLeaderboardMeta()).updatedAt).toBe(updatedAt);
    vi.setSystemTime((firstHour + 1) * hourMs - 1);
    await fetchLeaderboardMeta();
    vi.setSystemTime((firstHour + 1) * hourMs);
    await fetchLeaderboardMeta();

    expect(fetchMock.mock.calls).toEqual([
      [`${metaUrl}?hour=${firstHour}`],
      [`${metaUrl}?hour=${firstHour}`],
      [`${metaUrl}?hour=${firstHour + 1}`],
    ]);
  });

  it('reuses a board URL across hours until the metadata version changes', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ data: [] }));

    await fetchLeaderboardData(dataUrl, 1795700200759);
    vi.setSystemTime((firstHour + 1) * hourMs);
    await fetchLeaderboardData(dataUrl, 1795700200759);
    await fetchLeaderboardData(dataUrl, '2026-11-27T04:00:00Z');

    expect(fetchMock.mock.calls).toEqual([
      [`${dataUrl}?v=1795700200759`, { cache: 'force-cache' }],
      [`${dataUrl}?v=1795700200759`, { cache: 'force-cache' }],
      [`${dataUrl}?v=2026-11-27T04%3A00%3A00Z`, { cache: 'force-cache' }],
    ]);
  });

  it('rotates the board URL hourly when metadata has no version', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ data: [] }));

    await fetchLeaderboardData(dataUrl, null);
    vi.setSystemTime((firstHour + 1) * hourMs);
    await fetchLeaderboardData(dataUrl, null);

    expect(fetchMock.mock.calls).toEqual([
      [`${dataUrl}?v=hour-${firstHour}`, { cache: 'force-cache' }],
      [`${dataUrl}?v=hour-${firstHour + 1}`, { cache: 'force-cache' }],
    ]);
  });
});

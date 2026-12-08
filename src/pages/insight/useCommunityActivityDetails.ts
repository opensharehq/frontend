import { useEffect, useState } from 'react';
import { fetchCommunityActivityDetails } from './api/communityOpenRankDetails';
import type { CommunityActivityDetailsFile } from './domain/communityActivityDetails';

export function useCommunityActivityDetails(path: string) {
  const [result, setResult] = useState<{ path: string; details: CommunityActivityDetailsFile | null }>();

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void fetchCommunityActivityDetails(path, controller.signal).then((details) => {
      if (!controller.signal.aborted) setResult({ path, details });
    });
    return () => controller.abort();
  }, [path]);

  return result?.path === path ? result.details : null;
}

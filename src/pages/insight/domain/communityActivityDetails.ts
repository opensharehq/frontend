import { normalizeRepoPlatform } from './repoPlatform';

/** Each period contains [login, activity, id, platform, ...eventCounts] tuples. */
export type CommunityActivityDetailsFile = Record<string, unknown>;

// Keep the metric order aligned with the five event counts in the source tuple.
const COMMUNITY_ACTIVITY_FIELDS = ['openIssue', 'issueComment', 'openPull', 'reviewComment', 'mergedPull'] as const;
type ActivityCounts = Partial<Record<(typeof COMMUNITY_ACTIVITY_FIELDS)[number], number | null>>;

export function communityActivityActorKey(platform: unknown, id: unknown): string | null {
  if (typeof platform !== 'string' || !platform.trim()) return null;
  if (typeof id !== 'string' && typeof id !== 'number') return null;
  const actorId = String(id).trim();
  if (!actorId || actorId === '0') return null;
  return `${normalizeRepoPlatform(platform)}\0${actorId}`;
}

function parseCount(raw: unknown): number | null {
  if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return null;
  const count = Number(raw);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

export function getCommunityActivityCounts(
  details: CommunityActivityDetailsFile | null,
  period: string,
): Map<string, ActivityCounts> {
  const countsByActor = new Map<string, ActivityCounts>();
  const entries = details?.[period];
  if (!Array.isArray(entries)) return countsByActor;

  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length < 4) continue;
    const actor = communityActivityActorKey(entry[3], entry[2]);
    if (!actor) continue;

    const counts = countsByActor.get(actor) ?? {};
    COMMUNITY_ACTIVITY_FIELDS.forEach((field, index) => {
      const count = parseCount(entry[index + 4]);
      const previous = counts[field];
      counts[field] = count === null || previous === null ? null : (previous ?? 0) + count;
    });
    countsByActor.set(actor, counts);
  }

  return countsByActor;
}

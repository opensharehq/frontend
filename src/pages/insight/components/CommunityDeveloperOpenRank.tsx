import { Icon } from '@iconify/react/offline';
import { useEffect, useMemo, useState } from 'react';
import type { Lang, LeaderboardItem, LeaderboardMeta } from '../types/api';
import {
  communityActivityActorKey,
  getCommunityActivityCounts,
  type CommunityActivityDetailsFile,
} from '../domain/communityActivityDetails';
import {
  buildCommunityOpenRankDisplayRows,
  getCommunityOpenRankDataBounds,
  type CommunityOpenRankDetailsFile,
} from '../domain/communityOpenRankDetails';
import { TimeRangePicker } from './TimeRangePicker';
import { LeaderboardAvatar } from './LeaderboardAvatar';
import { PaginationControl } from './PaginationControl';
import { DeltaDisplay } from './DeltaDisplay';
import { getDeveloperProfileUrlByPlatform } from '../domain/repoPlatform';
import { RepoPlatformIcon } from './RepoPlatformIcon';
import { InsightDetailSectionHeader } from './InsightDetailVisuals';

const PAGE_SIZE = 10;
const ACTIVITY_COLUMNS = [
  ['openIssue', 'insight.detailStatOpenIssue', 'w-28'],
  ['issueComment', 'insight.detailStatIssueComment', 'w-30'],
  ['openPull', 'insight.detailStatOpenPull', 'w-23'],
  ['reviewComment', 'insight.detailStatReviewComment', 'w-22'],
] as const;

type Props = {
  details: CommunityOpenRankDetailsFile;
  activityDetails: CommunityActivityDetailsFile | null;
  meta: LeaderboardMeta | null;
  timeType: 'month' | 'year';
  sectionTimeValue: string;
  onSectionTimeChange: (v: string) => void;
  onDeveloperClick: (item: LeaderboardItem) => void;
  lang: Lang;
  t: (k: string) => string;
  detailHeader?: {
    eyebrow: string;
    title: string;
    description: string;
  };
};

export function CommunityDeveloperOpenRank({
  details,
  activityDetails,
  meta,
  timeType,
  sectionTimeValue,
  onSectionTimeChange,
  onDeveloperClick,
  lang,
  t,
  detailHeader,
}: Props) {
  const [page, setPage] = useState(1);

  const dataBounds = useMemo(() => getCommunityOpenRankDataBounds(details, timeType), [details, timeType]);

  const rows = useMemo(
    () => buildCommunityOpenRankDisplayRows(details, timeType, sectionTimeValue, meta, dataBounds),
    [details, timeType, sectionTimeValue, meta, dataBounds],
  );
  const activityByActor = useMemo(
    () => getCommunityActivityCounts(activityDetails, sectionTimeValue),
    [activityDetails, sectionTimeValue],
  );

  useEffect(() => {
    if (!dataBounds) return;
    const v = sectionTimeValue;
    if (timeType === 'year') {
      const y = parseInt(v, 10);
      if (Number.isNaN(y) || y < dataBounds.minYear || y > dataBounds.maxYear) {
        const clamped = Math.min(Math.max(Number.isNaN(y) ? dataBounds.maxYear : y, dataBounds.minYear), dataBounds.maxYear);
        onSectionTimeChange(String(clamped));
      }
    } else {
      if (v < dataBounds.minMonth || v > dataBounds.maxMonth) {
        onSectionTimeChange(v < dataBounds.minMonth ? dataBounds.minMonth : dataBounds.maxMonth);
      }
    }
  }, [dataBounds, timeType, sectionTimeValue, onSectionTimeChange]);

  const totalPages = rows.length === 0 ? 0 : Math.ceil(rows.length / PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [details, timeType, sectionTimeValue]);

  useEffect(() => {
    if (totalPages <= 0) return;
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  const pageRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return rows.slice(start, start + PAGE_SIZE);
  }, [rows, page]);

  const controls = (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
      <div className="w-40 min-w-[9rem] flex-shrink-0 sm:w-44 sm:min-w-[9.5rem]">
        <TimeRangePicker
          meta={meta}
          timeType={timeType}
          timeValue={sectionTimeValue}
          lang={lang}
          t={t}
          hideOuterLabel
          dense
          boundsOverride={dataBounds}
          onValueChange={onSectionTimeChange}
          onCommit={() => {}}
        />
      </div>
      {totalPages > 0 ? (
        <div className="w-[8rem] flex-shrink-0 sm:w-36">
          <PaginationControl
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            compact
            dense
            showWhenSinglePage
          />
        </div>
      ) : null}
    </div>
  );

  return (
    <div>
      {detailHeader ? (
        <InsightDetailSectionHeader
          icon="ranking"
          eyebrow={detailHeader.eyebrow}
          title={detailHeader.title}
          description={detailHeader.description}
          controls={controls}
        />
      ) : (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3 sm:items-center">
          <h4 className="text-sm font-mono font-semibold text-card-foreground">
            {t('insight.detailCommunityDevelopersHeading')}
          </h4>
          {controls}
        </div>
      )}
      <div
        className="overflow-x-auto rounded-lg border border-border bg-card"
        role="region"
        aria-label={t('insight.detailCommunityDevelopersHeading')}
        tabIndex={0}
      >
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm font-mono text-muted-foreground">{t('insight.noData')}</p>
        ) : (
          <table className="w-full min-w-[59rem] table-fixed text-xs">
            <thead className="whitespace-nowrap bg-background font-mono leading-tight text-muted-foreground [&_th]:py-2 [&_th]:font-semibold">
              <tr>
                <th scope="col" className="w-20 px-2">{t('insight.detailCommunityColRank')}</th>
                <th scope="col" className="w-16 px-0.5">{t('insight.detailCommunityColPlatform')}</th>
                <th scope="col" className="px-2 text-left">{t('insight.headerName')}</th>
                <th scope="col" className="w-30 px-2">{t('insight.detailCommunityColUserDashboard')}</th>
                <th scope="col" className="w-20 px-2 text-right">{t('insight.headerOpenRank')}</th>
                <th scope="col" className="w-20 px-2 text-right">{t('insight.detailCommunityColChange')}</th>
                {ACTIVITY_COLUMNS.map(([field, label, width]) => (
                  <th key={field} scope="col" className={`${width} px-2 text-right`}>{t(label)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="[&_td]:px-2 [&_td]:py-1">
              {pageRows.map((r) => {
                const profileUrl = getDeveloperProfileUrlByPlatform(r.platform, r.login);
                const nameCls = 'block truncate text-xs font-medium leading-tight text-foreground';
                const actorKey = communityActivityActorKey(r.platform, r.id);
                const counts = actorKey ? activityByActor.get(actorKey) : undefined;
                return (
                  <tr
                    key={`${r.platform}-${r.id}-${r.login}`}
                    className="border-t border-border/60 transition-colors hover:bg-secondary/70"
                  >
                    <td>
                      <div className="flex items-center gap-1">
                        <span className="w-6 shrink-0 text-center font-mono font-bold tabular-nums text-muted-foreground">
                          {r.rank}
                        </span>
                        <DeltaDisplay value={r.rankDelta} isInt compact />
                      </div>
                    </td>
                    <td>
                      <span className="flex justify-center" title={r.platform} aria-label={r.platform}>
                        <RepoPlatformIcon platform={r.platform} size="xs" />
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="relative size-7 shrink-0">
                          <LeaderboardAvatar avatar={r.avatarUrl} displayName={r.login} sizeClass="size-7" circular />
                        </div>
                        {profileUrl === '#' ? (
                          <span className={nameCls}>{r.login}</span>
                        ) : (
                          <a
                            href={profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${nameCls} hover:text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded`}
                          >
                            {r.login}
                          </a>
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        title={t('insight.detailCommunityColUserDashboard')}
                        aria-label={t('insight.detailCommunityColUserDashboard')}
                        onClick={() =>
                          onDeveloperClick({
                            itemType: 'user',
                            platform: r.platform,
                            id: r.id,
                            login: r.login,
                            name: r.login,
                            avatar: r.avatarUrl,
                          })
                        }
                        className="mx-auto flex size-10 items-center justify-center rounded-lg border border-border bg-secondary text-primary transition-colors hover:border-primary/50 hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:size-8"
                      >
                        <Icon icon="mdi:view-dashboard-outline" className="text-lg" aria-hidden />
                      </button>
                    </td>
                    <td className="text-right font-mono text-sm font-bold leading-none tabular-nums text-foreground">
                      {r.score.toFixed(1)}
                    </td>
                    <td>
                      <div className="flex justify-end"><DeltaDisplay value={r.openrankDelta} compact /></div>
                    </td>
                    {ACTIVITY_COLUMNS.map(([field]) => (
                      <td key={field} className="text-right font-mono tabular-nums text-foreground">
                        {counts?.[field] ?? '-'}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

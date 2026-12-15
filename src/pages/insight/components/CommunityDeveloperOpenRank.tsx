import { Icon } from '@iconify/react/offline';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
  type CommunityOpenRankDisplayRow,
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

  const timePicker = (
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
  );
  return (
    <CommunityDeveloperRanking
      rows={rows}
      t={t}
      full={{ timePicker, activityByActor, detailHeader }}
      onSelect={(r) => onDeveloperClick({
        itemType: 'user',
        platform: r.platform,
        id: r.id,
        login: r.login,
        name: r.login,
        avatar: r.avatarUrl,
      })}
    />
  );
}

type RankingProps<Row extends CommunityOpenRankDisplayRow> = {
  rows: Row[];
  t: Props['t'];
  onSelect: (row: Row) => void;
  full?: {
    timePicker: ReactNode;
    activityByActor: ReturnType<typeof getCommunityActivityCounts>;
    detailHeader?: Props['detailHeader'];
  };
};

/** Fixed-window previews supply pre-ranked rows and omit the full dashboard controls. */
export function CommunityDeveloperRanking<Row extends CommunityOpenRankDisplayRow>({
  rows, t, onSelect, full,
}: RankingProps<Row>) {
  const [page, setPage] = useState(1);
  const pageSize = full ? PAGE_SIZE : 5;
  const totalPages = Math.ceil(rows.length / pageSize);
  const detailHeader = full?.detailHeader;
  useEffect(() => {
    setPage(1);
  }, [rows]);
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  const controls = (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
      {full?.timePicker}
      {totalPages > 0 ? (
        <div className={full ? 'w-[8rem] flex-shrink-0 sm:w-36' : 'w-40 shrink-0 sm:w-36'}>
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
          <table className={`w-full table-fixed text-xs ${full ? 'min-w-[59rem]' : ''}`}>
            <thead className="whitespace-nowrap bg-background font-mono leading-tight text-muted-foreground [&_th]:py-2 [&_th]:font-semibold">
              <tr>
                <th scope="col" className={full ? 'w-20 px-2' : 'w-11'}>{t('insight.detailCommunityColRank')}</th>
                {full && <th scope="col" className="w-16 px-0.5">{t('insight.detailCommunityColPlatform')}</th>}
                <th scope="col" className="px-2 text-left">{t('insight.headerName')}</th>
                {full && <th scope="col" className="w-30 px-2">{t('insight.detailCommunityColUserDashboard')}</th>}
                <th scope="col" className={full ? 'w-20 px-2 text-right' : 'w-28 px-2 text-right whitespace-normal text-balance'}>
                  {t(full ? 'insight.headerOpenRank' : 'insight.talentOpenrankContribution')}
                </th>
                {full && <th scope="col" className="w-20 px-2 text-right">{t('insight.detailCommunityColChange')}</th>}
                {full && ACTIVITY_COLUMNS.map(([field, label, width]) => (
                  <th key={field} scope="col" className={`${width} px-2 text-right`}>{t(label)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="[&_td]:px-2 [&_td]:py-1">
              {pageRows.map((r) => {
                const profileUrl = getDeveloperProfileUrlByPlatform(r.platform, r.login);
                const nameCls = 'block truncate text-xs font-medium leading-tight text-foreground';
                const actorKey = communityActivityActorKey(r.platform, r.id);
                const counts = actorKey ? full?.activityByActor.get(actorKey) : undefined;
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
                        {full && <DeltaDisplay value={r.rankDelta} isInt compact />}
                      </div>
                    </td>
                    {full && (
                      <td>
                        <span className="flex justify-center" title={r.platform} aria-label={r.platform}>
                          <RepoPlatformIcon platform={r.platform} size="xs" />
                        </span>
                      </td>
                    )}
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="relative size-7 shrink-0">
                          <LeaderboardAvatar avatar={r.avatarUrl} displayName={r.login} sizeClass="size-7" circular />
                          {!full && (
                            <span className="absolute -right-1 -bottom-1 rounded-full bg-card p-0.5 leading-none" title={r.platform}>
                              <RepoPlatformIcon platform={r.platform} size="xs" />
                            </span>
                          )}
                        </div>
                        {!full ? (
                          <button
                            type="button"
                            className={`${nameCls} min-w-0 cursor-pointer rounded py-2 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring`}
                            onClick={() => onSelect(r)}
                            title={`${r.login} · ${r.platform}`}
                          >
                            {r.login}
                          </button>
                        ) : profileUrl === '#' ? (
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
                    {full && (
                      <td>
                        <button
                          type="button"
                          title={t('insight.detailCommunityColUserDashboard')}
                          aria-label={t('insight.detailCommunityColUserDashboard')}
                          onClick={() => onSelect(r)}
                          className="mx-auto flex size-10 items-center justify-center rounded-lg border border-border bg-secondary text-primary transition-colors hover:border-primary/50 hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:size-8"
                        >
                          <Icon icon="mdi:view-dashboard-outline" className="text-lg" aria-hidden />
                        </button>
                      </td>
                    )}
                    <td className="text-right font-mono text-sm font-bold leading-none tabular-nums text-foreground">
                      {r.score.toFixed(1)}
                    </td>
                    {full && (
                      <td>
                        <div className="flex justify-end"><DeltaDisplay value={r.openrankDelta} compact /></div>
                      </td>
                    )}
                    {full && ACTIVITY_COLUMNS.map(([field]) => (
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

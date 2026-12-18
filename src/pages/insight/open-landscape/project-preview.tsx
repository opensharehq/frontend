import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { LeaderboardAvatar } from '../components/LeaderboardAvatar';
import { TrendChart } from '../components/TrendChart';
import { inferLabelAvatarUrl } from '../domain/repoPlatform';
import { getLabelDetailPath } from '../domain/routes';
import { EMPTY_TREND } from '../domain/trends';
import type { TrendSeries } from '../types/api';
import type { PreviewLoader, ProjectMeta } from './api';
import { displayName, selectInitiator, type ProjectItem } from './model';

export function ProjectPreview({ project, zh, load }: {
  project: ProjectItem; zh: boolean; load: PreviewLoader;
}) {
  const { t } = useTranslation();
  const [meta, setMeta] = useState<ProjectMeta | null>();
  const [trend, setTrend] = useState<TrendSeries>();
  const { id, openrank, owner } = project;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void load.metadata(id, signal).catch(() => null).then(data => {
      if (!signal.aborted) setMeta(data);
    });
    void load.trend(id, signal).catch(() => EMPTY_TREND).then(data => {
      if (!signal.aborted) setTrend(data);
    });
    return () => controller.abort();
  }, [id, load]);

  const algorithms = project.meta?.cryptography?.algorithms;
  const name = displayName({ ...project, ...meta }, zh);
  const openProject = t('insight.landscape.openProject', { name });
  const initiator = project.initiator ?? selectInitiator(meta?.labels ?? []);
  const descriptionZh = meta?.description_zh?.trim() || project.description_zh?.trim();
  const descriptionEn = meta?.description?.trim() || project.description?.trim();
  const description = (zh && descriptionZh) || descriptionEn || descriptionZh;

  return (
    <>
      <div className="flex items-center gap-3">
        <div className="landscape-art size-10 shrink-0 overflow-hidden" aria-hidden="true">
          <LeaderboardAvatar avatar={inferLabelAvatarUrl(id)} displayName={name} sizeClass="size-full" bordered={false} />
        </div>
        <div className="min-w-0">
          <strong className="block text-base leading-snug">{name}</strong>
          <div className="mt-0.5 text-xs">
            <span className="text-muted-foreground">
              {t(initiator || !owner ? 'insight.landscape.initiator' : 'insight.landscape.owner')} · </span>
            {initiator ? displayName(initiator, zh) : owner || '—'}
          </div>
        </div>
        <Button asChild variant="ghost" size="icon" className="ml-auto size-8 self-start text-primary">
          <a href={getLabelDetailPath(id)} target="_blank" rel="noopener noreferrer"
            aria-label={openProject} title={openProject}>
            <ExternalLink aria-hidden="true" />
          </a>
        </Button>
      </div>
      {meta === undefined && !description ? (
        <div className="my-3 h-5 w-4/5 rounded bg-secondary motion-safe:animate-pulse" aria-hidden="true" />
      ) : (
        <p className="my-3 text-[.8125rem] leading-relaxed">{description || t('insight.landscape.noDescription')}</p>
      )}
      {algorithms && (
        <p className="mb-3 max-h-20 overflow-auto text-xs leading-relaxed text-muted-foreground">
          {algorithms.length ? (
            <><strong>{t('insight.landscape.algorithms')}</strong> · {algorithms.join(' · ')}</>
          ) : t('insight.landscape.unconfirmed')}
        </p>
      )}
      <div className="border-t border-border pt-3">
        {trend?.months.length ? (
          <TrendChart values={trend.values} monthLabels={trend.months}
            label={t('insight.detailChartInfluenceTrend')} noDataText={t('insight.noData')} />
        ) : (
          <div className="text-xs tabular-nums" aria-busy={!trend}>
            <strong>OpenRank{openrank && ` · ${openrank.month} · ${openrank.value.toLocaleString(zh ? 'zh-CN' : 'en-US')}`}</strong>
            {trend ? <p className="mt-2 text-muted-foreground">{t('insight.landscape.noTrend')}</p> : (
              <p className="mt-3 grid h-36 place-items-center rounded bg-secondary/40 text-muted-foreground">
                {t('common.loading')}
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

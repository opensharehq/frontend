import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronRight, Crosshair, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '../icons/registerMdiOffline';
import { CommunityDeveloperRanking } from '../components/CommunityDeveloperOpenRank';
import { InsightDetailHero, InsightDetailMetricCard } from '../components/InsightDetailVisuals';
import { LeaderboardAvatar } from '../components/LeaderboardAvatar';
import { RepoPlatformIcon } from '../components/RepoPlatformIcon';
import { TrendChart, type TrendChartTone } from '../components/TrendChart';
import { normalizeInsightLang } from '../domain/lang';
import { getDeveloperDetailPath, getLabelDetailPath } from '../domain/routes';
import { inferDeveloperAvatarUrl, inferLabelAvatarUrl } from '../domain/repoPlatform';
import type { GalaxyGraph, GalaxyDetail, GalaxyNode, Series } from './types';
import './details.css';

type Props = {
  graph: GalaxyGraph;
  index: number;
  sourceProject?: number;
  detail?: GalaxyDetail;
  error: boolean;
  onRetry: () => void;
  onSelect: (index: number) => void;
  onLocate: () => void;
  onClose: () => void;
};

function useLabels() {
  const { t, i18n } = useTranslation();
  const zh = normalizeInsightLang(i18n.language) === 'zh';
  return { t, zh, text: (chinese: string, english: string) => zh ? chinese : english };
}

function displayName(node: GalaxyNode, zh: boolean) {
  return zh && node.kind === 'project' && node.nameZh ? node.nameZh : node.name;
}

function MonthlyChart({ months, values = [], label, tone }: {
  months: string[];
  values?: Series;
  label: string;
  tone: TrendChartTone;
}) {
  const { text, t } = useLabels();
  const count = values.filter((v) => v !== null).length;
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <TrendChart values={values} monthLabels={months} label={label} noDataText={t('insight.noData')} tone={tone} />
      {count > 0 && count < months.length && (
        <p className="mt-2 text-xs text-muted-foreground">
          {text(`有数据的月份 ${count}/${months.length}，缺失月份留空`, `${count}/${months.length} months reported. Gaps indicate missing data.`)}
        </p>
      )}
    </div>
  );
}

function Metrics({ node, detail, months }: { node: GalaxyNode; detail?: GalaxyDetail; months: string[] }) {
  const { text, t } = useLabels();
  const [active, setActive] = useState(0);
  const metrics = [
    { key: 'openrank', icon: 'openrank', tone: 'amber', line: 'violet', label: text('累计影响力', 'Total influence'), trend: t('insight.detailStatOpenRankInfluence') },
    { key: 'activity', icon: 'activity', tone: 'lime', line: 'lime', label: text('累计活跃度', 'Total activity'), trend: t('insight.detailStatActivity') },
    { key: 'participants', icon: 'developers', tone: 'cyan', line: 'cyan', label: text('开发者人次', 'Developer-months'), trend: t('insight.detailStatDeveloperCount') },
    { key: 'items', icon: 'issuesOpen', tone: 'violet', line: 'amber', label: text('活跃 Issue/PR', 'Active issues/PRs'), trend: text('活跃 Issue/PR 数量', 'Active issues/PRs') },
  ] as const;
  const metric = metrics[active];
  return (
    <div className="grid min-w-0 gap-2">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={text('选择月度趋势指标', 'Choose a monthly trend')}>
        {metrics.slice(0, node.kind === 'project' ? 4 : 2).map(({ key, icon, label, tone }, i) => {
          const known = detail?.[key]?.filter((v): v is number => v !== null);
          const total = key === 'openrank' ? node.score : known?.length ? known.reduce((a, b) => a + b, 0) : null;
          const partial = key !== 'openrank' && known?.length && known.length < months.length;
          return (
            <button
              key={key}
              type="button"
              className="min-w-0 cursor-pointer rounded-xl text-left hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              aria-pressed={active === i}
              onClick={() => setActive(i)}
            >
              <InsightDetailMetricCard
                compact icon={icon} tone={tone} label={label}
                value={total === null ? '—' : total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                change={partial ? `${known.length}/${months.length} ${text('月', 'mo')}` : null}
              />
            </button>
          );
        })}
      </div>
      {node.kind === 'project' && (
        <p className="text-xs text-muted-foreground">
          {text('开发者人次与活跃 Issue/PR 按月累计，跨月可重复。', 'Participants and active issues/PRs are summed monthly and may repeat across months.')}
        </p>
      )}
      {detail && (
        <MonthlyChart
          key={metric.key} months={months} values={detail[metric.key]} tone={metric.line}
          label={`${metric.trend} · ${text('月度', 'Monthly')}`}
        />
      )}
    </div>
  );
}

function ProjectContributors({ graph, node, onSelect }: Pick<Props, 'graph' | 'onSelect'> & { node: GalaxyNode }) {
  const { t } = useLabels();
  const rows = useMemo(() => node.links.slice().sort((a, b) => a.rank - b.rank).flatMap((link) => {
    const developer = graph.nodes[link.developer];
    if (developer.kind !== 'developer') return [];
    const { platform, actorId, name } = developer;
    return [{
      index: link.developer, platform, id: actorId, login: name, score: link.score, rank: link.rank,
      avatarUrl: inferDeveloperAvatarUrl(platform, name, actorId), rankDelta: null, openrankDelta: null,
    }];
  }), [graph, node]);
  return <CommunityDeveloperRanking rows={rows} t={t} onSelect={(row) => onSelect(row.index)} />;
}

function DeveloperProjects({ graph, index, sourceProject, onSelect, detail }: Props) {
  const { text, zh } = useLabels();
  const links = graph.nodes[index].links;
  const [selected, setSelected] = useState(() => links.find((link) => link.project === sourceProject) ?? links[0]);
  if (!selected) return null;
  const project = graph.nodes[selected.project];
  return (
    <section className="grid min-w-0 gap-2">
      <h3 className="text-sm font-semibold">{text('上榜项目', 'Ranked projects')} · {links.length}</h3>
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        <div className="flex justify-between gap-2 px-3 py-2 text-xs text-muted-foreground">
          <span>{text('排名 · 项目', 'Rank · Project')}</span>
          <span>{text('累计贡献度', 'Total contribution')}</span>
        </div>
        {links.map((link) => {
          const { project: projectIndex, rank, score } = link;
          const name = displayName(graph.nodes[projectIndex], zh);
          const open = text(`查看项目 ${name}`, `Open project ${name}`);
          return (
            <div key={projectIndex} className="flex items-center gap-1 p-1">
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg p-2 text-left text-xs hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary"
                aria-pressed={projectIndex === selected.project}
                aria-label={text(`查看 ${name} 的贡献趋势`, `Show contributions to ${name}`)}
                onClick={() => setSelected(link)}
              >
                <span className="font-mono text-muted-foreground">#{rank}</span>
                <span className="min-w-0 flex-1 truncate font-medium" title={name}>{name}</span>
                <strong className="font-mono tabular-nums">{score.toFixed(1)}</strong>
              </button>
              <button type="button" className="galaxy-detail-action" title={open} aria-label={open} onClick={() => onSelect(projectIndex)}>
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      {detail && (
        <MonthlyChart
          key={project.id} values={detail.contributions?.[project.id]} months={graph.months} tone="lime"
          label={text(`${displayName(project, zh)} · 月度贡献度`, `${displayName(project, zh)} · Monthly contribution`)}
        />
      )}
    </section>
  );
}

function Preview(props: Props) {
  const { graph, index, detail, error, onSelect, onLocate, onClose, onRetry } = props;
  const { months, nodes, labels } = graph;
  const node = nodes[index];
  const { t, zh, text } = useLabels();
  const isProject = node.kind === 'project';
  const name = displayName(node, zh);
  const alternate = isProject ? (zh ? node.name : node.nameZh) : '';
  const url = isProject ? getLabelDetailPath(node.id) : getDeveloperDetailPath(node.platform, encodeURIComponent(node.name));
  const avatar = isProject ? inferLabelAvatarUrl(node.id) : inferDeveloperAvatarUrl(node.platform, node.name, node.actorId);
  const labelNames = (ids: string[]) => ids
    .map((id) => (zh && labels[id]?.nameZh) || labels[id]?.name || id)
    .join(zh ? '、' : ', ');
  const period = `${months[0]} – ${months[months.length - 1]}`;
  const description = (zh && detail?.descriptionZh) || detail?.description;
  return (
    <div className="galaxy-details">
      <div className="flex items-center gap-1">
        <span className="mr-auto font-mono text-xs text-muted-foreground">{period}</span>
        <button type="button" className="galaxy-detail-action" onClick={onLocate}>
          <Crosshair className="size-4" aria-hidden /> {text('定位', 'Locate')}
        </button>
        <button type="button" className="galaxy-detail-action" aria-label={t('common.close')} onClick={onClose}>
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <InsightDetailHero
        tone={isProject ? 'label' : 'developer'}
        eyebrow={t('insight.detailDataProfile')}
        kindLabel={t(isProject ? 'insight.detailSectionProject' : 'insight.detailSectionDeveloper')}
        title={isProject ? name : `@${name}`}
        titleMeta={alternate && alternate !== name && <span className="insight-detail-hero__title-meta">{alternate}</span>}
        avatar={<LeaderboardAvatar avatar={avatar} displayName={name} sizeClass="size-full" circular={!isProject} bordered={false} />}
        badges={!isProject && (
          <span className="insight-detail-hero__badge gap-1"><RepoPlatformIcon platform={node.platform} size="xs" />{node.platform}</span>
        )}
        action={(
          <a className="galaxy-detail-action" href={url} target="_blank" rel="noopener noreferrer">
            {text('打开完整看板', 'Open full dashboard')} <ArrowUpRight className="size-4" aria-hidden />
          </a>
        )}
      />
      {isProject && (
        <div className="grid gap-1 text-xs leading-relaxed">
          {description && <p title={description} className="mb-1 line-clamp-3 text-muted-foreground">{description}</p>}
          {[
            [t('insight.techArea'), labelNames(node.domains) || text('未分类', 'Unclassified')],
            [t('insight.detailSectionEntity'), labelNames(node.initiators)],
            [t('insight.detailSectionFoundation'), labelNames(node.foundations)],
          ].map(([title, value]) => value && (
            <div key={title} className="flex gap-2">
              <span className="shrink-0 text-muted-foreground">{title}</span>
              <span>{value}</span>
            </div>
          ))}
          {node.overlap && <span className="text-chart-4">{text('标签范围重叠', 'Overlapping project scope')}</span>}
        </div>
      )}
      <Metrics node={node} detail={detail} months={months} />
      {error ? (
        <div role="alert" className="flex items-center gap-2 text-xs">
          <span>{text('月度数据加载失败', 'Could not load monthly data')}</span>
          <button type="button" className="galaxy-detail-action" onClick={onRetry}>{t('common.retry')}</button>
        </div>
      ) : !detail && <p role="status" className="text-xs text-muted-foreground">{t('common.loading')}</p>}
      {isProject ? (
        <>
          <ProjectContributors graph={graph} node={node} onSelect={onSelect} />
          {node.nearby.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">{text('关联项目', 'Related projects')}</h3>
              <div className="flex flex-wrap gap-1">
                {node.nearby.map((i) => (
                  <button key={i} type="button" className="galaxy-detail-action" onClick={() => onSelect(i)}>
                    {displayName(nodes[i], zh)}
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : <DeveloperProjects {...props} />}
    </div>
  );
}

export function GalaxyDetails(props: Props) {
  return <Preview key={`${props.graph.version}:${props.index}:${props.sourceProject}`} {...props} />;
}

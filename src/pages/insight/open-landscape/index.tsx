import { useEffect, useId, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { Bot, ChevronDown, Cloud, Database, ExternalLink, HelpCircle, KeyRound, Landmark, Layers3, Minus, Plus, Search, X } from 'lucide-react';
import { ThemeToggle } from '@/app/components/theme-toggle';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { Input } from '@/app/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { LeaderboardAvatar } from '../components/LeaderboardAvatar';
import { normalizeInsightLang } from '../domain/lang';
import { inferLabelAvatarUrl } from '../domain/repoPlatform';
import { getLabelDetailPath } from '../domain/routes';
import { createPreviewLoader, domains, loadDomain, type PreviewLoader } from './api';
import { ProjectPreview } from './project-preview';
import {
  buildLandscape, displayName, readCategory, groupSpans, LARGE_CARD_THRESHOLD, projectColumns, projectLogoSize, projectSpan, slug,
  type Category, type ProjectItem,
} from './model';
import './landscape.css';

const domainIcons: Record<string, typeof Bot> = { agentic_ai: Bot, database: Database, cloud_native: Cloud, cryptography: KeyRound };
const sizes = [75, 85, 100, 115, 130];

function CardSizeHelp() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Tooltip open={open} onOpenChange={setOpen} delayDuration={150}>
      <TooltipTrigger type="button" aria-label={t('insight.landscape.cardSizeHelp')}
        className="grid size-6 place-items-center rounded-full hover:text-primary focus-visible:text-primary"
        // Keep a tap from opening on focus and immediately closing on click.
        onMouseDown={event => event.preventDefault()}
        onClick={event => {
          event.preventDefault();
          setOpen(!open);
        }}>
        <HelpCircle className="size-4" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={5} collisionPadding={10} className="max-w-64 leading-relaxed shadow-md">
        {t('insight.landscape.largeCards', { threshold: LARGE_CARD_THRESHOLD })}
      </TooltipContent>
    </Tooltip>
  );
}

function categoryDescription(category: Category | null | undefined, zh: boolean) {
  return (zh && category?.description_zh) || category?.description || undefined;
}

function CategoryName({ category, zh }: { category: Category; zh: boolean }) {
  const name = displayName(category, zh);
  const description = categoryDescription(category, zh);

  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="min-w-0 truncate cursor-help rounded-sm hover:underline hover:decoration-dotted">{name}</span>
      </TooltipTrigger>
      <TooltipContent sideOffset={4} collisionPadding={8} className="max-w-72 wrap-anywhere text-pretty leading-relaxed shadow-md">
        <span className="block font-semibold">{name}</span>
        {description && <span className="block">{description}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

function ProjectTile({ project, logoSize, zh, ownerLabel, preview, side, viewport }: {
  project: ProjectItem; logoSize: number; zh: boolean; ownerLabel: string;
  preview: PreviewLoader; side: 'right' | 'bottom'; viewport: HTMLDivElement | null;
}) {
  const previewId = useId();
  const { initiator, owner } = project;
  const span = projectSpan(project);
  const name = displayName(project, zh);
  const foundation = initiator?.type === 'Foundation';
  const caption = initiator ? displayName(initiator, zh) : owner && `@${owner}`;
  const affiliation = initiator ? caption : owner && `${ownerLabel} · ${owner}`;
  const description = [name, affiliation].filter(Boolean).join(' · ');

  return (
    <li className="min-w-0" data-large={span === 2}>
      <HoverCard openDelay={220} closeDelay={140}>
        <HoverCardTrigger asChild>
          <Link to={getLabelDetailPath(project.id)} className="landscape-project" data-foundation={foundation}
            aria-label={description} aria-describedby={previewId}>
            <span className="landscape-logo" aria-hidden="true">
              <span className="landscape-art" style={{ width: `calc(${logoSize * span}px * var(--scale))` }}>
                <LeaderboardAvatar avatar={inferLabelAvatarUrl(project.id)} displayName={name}
                  sizeClass="size-full" loading="lazy" bordered={false} />
              </span>
            </span>
            <span className="w-full truncate font-semibold">{name}</span>
            <span className="landscape-caption">
              {foundation && <Landmark className="size-3 shrink-0" aria-hidden="true" />}
              <span className="truncate">{caption || '—'}</span>
            </span>
          </Link>
        </HoverCardTrigger>
        <HoverCardContent id={previewId} role="region" aria-label={name} side={side} sideOffset={6}
          container={viewport} collisionBoundary={viewport} collisionPadding={10} hideWhenDetached
          className="landscape-preview shadow-xl">
          <ProjectPreview project={project} zh={zh} load={preview} />
        </HoverCardContent>
      </HoverCard>
    </li>
  );
}

export default function OpenLandscapePage() {
  const { t, i18n } = useTranslation();
  const zh = normalizeInsightLang(i18n.language) === 'zh';
  const [params, setParams] = useSearchParams();
  const selected = domains.find(item => slug(item) === params.get('domain')) ?? domains[0];
  const [loaded, setLoaded] = useState<Partial<Record<string, Category | null>>>({});
  const [preview] = useState(createPreviewLoader);
  const domain = loaded[selected.id];

  useEffect(() => {
    if (domain !== undefined) return;
    const controller = new AbortController();
    void loadDomain(selected.id, controller.signal)
      .then(meta => {
        if (controller.signal.aborted) return;
        const result = readCategory(meta);
        setLoaded(prev => ({ ...prev, [selected.id]: result }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded(prev => ({ ...prev, [selected.id]: null }));
      });
    return () => controller.abort();
  }, [domain, selected]);

  function retry() {
    const next = { ...loaded };
    delete next[selected.id];
    setLoaded(next);
  }

  const category = domain?.children.find(item => slug(item) === params.get('category'));
  const query = params.get('q') ?? '';
  const { sections, count } = useMemo(() => domain
    ? buildLandscape(domain, category ? slug(category) : '', query)
    : { sections: [], count: 0 },
    [category, domain, query]);
  const [zoom, setZoom] = useState(100);
  const [width, setWidth] = useState(1000);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewport]);

  useLayoutEffect(() => {
    if (viewport) viewport.scrollTop = 0;
  }, [viewport, domain, category, query]);

  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const columns = Math.max(2, Math.floor(width / (0.92 * zoom)));
  const zoomIndex = sizes.indexOf(zoom);
  const domainKey = slug(selected);
  const crypto = domainKey === 'cryptography';
  const searchLabel = t(crypto ? 'insight.landscape.searchCrypto' : 'insight.landscape.search');
  const ownerLabel = t('insight.landscape.owner');

  return (
    <Tabs className="landscape" value={domainKey} onValueChange={value => setParams({ domain: value })}>
      <header className="landscape-header">
        <div className="flex items-center gap-2.5">
          <Layers3 className="size-6 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.insightOpenLandscape')}</h1>
          <div className="landscape-count flex items-center gap-0.5">
            <span aria-live="polite">{domain && t('insight.landscape.projects', { count })}</span>
            <CardSizeHelp />
          </div>
        </div>
        <div className="landscape-search relative">
          <Search className="absolute top-2.5 left-3 size-4" aria-hidden="true" />
          <Input className="h-9 px-9" value={query} aria-label={searchLabel} placeholder={searchLabel}
            onChange={event => filter('q', event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') filter('q', ''); }} />
          {query && <button className="absolute inset-y-0 right-0 grid w-9 place-items-center" type="button"
            aria-label={t('insight.clearSearch')} onClick={() => filter('q', '')}><X className="size-4" /></button>}
        </div>
        <ThemeToggle className="size-9 shrink-0" />
      </header>
      <div className="landscape-toolbar">
        <TabsList className="landscape-tabs" aria-label={t('insight.landscape.domains')}>
          {domains.map(item => {
            const Icon = domainIcons[slug(item)] ?? Layers3;
            return (
              <TabsTrigger key={item.id} value={slug(item)} title={categoryDescription(loaded[item.id], zh)}>
                <Icon aria-hidden="true" />{displayName(loaded[item.id] ?? item, zh)}
              </TabsTrigger>
            );
          })}
        </TabsList>
        <div className="landscape-filters">
          <div className="relative min-w-0 flex-1">
            <select disabled={!domain} aria-label={t('insight.landscape.category')} value={category ? slug(category) : ''}
              onChange={event => filter('category', event.target.value)}>
              <option value="">{t('insight.landscape.all')}</option>
              {domain?.children.map(item => (
                <option key={item.id} value={slug(item)} title={categoryDescription(item, zh)}>{displayName(item, zh)}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-2.5 right-2 size-4" aria-hidden="true" />
          </div>
          <div className="landscape-zoom">
            <button type="button" aria-label={t('insight.landscape.zoomOut')} disabled={!zoomIndex}
              onClick={() => setZoom(sizes[zoomIndex - 1])}><Minus /></button>
            <button type="button" aria-label={t('insight.landscape.resetZoom')} onClick={() => setZoom(100)}>{zoom}%</button>
            <button type="button" aria-label={t('insight.landscape.zoomIn')} disabled={zoomIndex === sizes.length - 1}
              onClick={() => setZoom(sizes[zoomIndex + 1])}><Plus /></button>
          </div>
        </div>
      </div>
      <div ref={setViewport} className="landscape-scroll dark-scrollbar" style={{ '--scale': zoom / 100 } as CSSProperties}>
        <TabsContent value={domainKey} key={domainKey} className="space-y-5">
          {sections.map(({ parent, groups }) => {
            const spans = groupSpans(groups.map(group => group.cells), columns);
            return (
              <section key={parent.id} className="landscape-section">
                {parent !== domain && <h2 className="landscape-heading"><CategoryName category={parent} zh={zh} /></h2>}
                <div className="landscape-groups" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                  {groups.map(({ category: label, items }, i) => {
                    const Title = label === parent ? 'p' : parent === domain ? 'h2' : 'h3';
                    return (
                      <section key={label.id} className="landscape-group" style={{ gridColumn: 'span ' + spans[i] }}>
                        <Title className="landscape-group-title">
                          {label === parent
                            ? <span className="truncate" title={t('insight.landscape.direct')}>{t('insight.landscape.direct')}</span>
                            : <CategoryName category={label} zh={zh} />}
                          <span className="shrink-0 whitespace-nowrap text-xs font-medium">{items.length}</span>
                        </Title>
                        <ul style={{ gridTemplateColumns: `repeat(${projectColumns(items, spans[i])}, minmax(0, 1fr))` }}>
                          {items.map(item => (
                            <ProjectTile key={item.id} project={item} logoSize={projectLogoSize(item, label)}
                              zh={zh} ownerLabel={ownerLabel} preview={preview} viewport={viewport}
                              side={width >= 900 ? 'right' : 'bottom'} />
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {domain === undefined && <p role="status" className="py-16 text-center text-sm">{t('common.loading')}</p>}
          {domain === null && <div role="alert" className="flex flex-col items-center gap-3 py-16 text-sm">
            <p>{t('insight.landscape.unavailable')}</p>
            <button type="button" className="text-primary" onClick={retry}>{t('common.retry')}</button>
          </div>}
          {domain && !count && <div className="flex flex-col items-center gap-3 py-16 text-sm">
            <p>{t('insight.landscape.empty')}</p>
            <button className="text-primary" type="button" onClick={() => setParams({ domain: domainKey }, { replace: true })}>
              {t('insight.landscape.reset')}
            </button>
          </div>}
          <footer className="landscape-footer">
            <span>
              {t('insight.landscape.links')}
              <a href={selected.partner.href} target="_blank" rel="noopener noreferrer">
                {selected.partner.name} <ExternalLink aria-hidden="true" />
              </a>
            </span>
            <span>{t('insight.landscape.source')} <a href={crypto
              ? 'https://oss.open-digger.cn/technology/cryptography/README.md'
              : `https://github.com/X-lab2017/open-digger/tree/master/labeled_data/technology/${domainKey}`} target="_blank" rel="noopener noreferrer">
              OpenDigger{crypto && ' · TheLabLens / Crypto-cbom · CC BY-SA 4.0'} <ExternalLink aria-hidden="true" />
            </a></span>
          </footer>
        </TabsContent>
      </div>
    </Tabs>
  );
}

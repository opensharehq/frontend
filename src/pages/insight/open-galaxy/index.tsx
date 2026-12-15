import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTheme } from 'next-themes'
import { ArrowLeft, ArrowRight, Diamond, LoaderCircle, Maximize, Minus, Orbit, Plus, RotateCcw, Search } from 'lucide-react'
import { ThemeToggle } from '@/app/components/theme-toggle'
import { LeaderboardAvatar } from '../components/LeaderboardAvatar'
import { inferLabelAvatarUrl } from '../domain/repoPlatform'
import { GalaxyDetails } from './GalaxyDetails'
import { detailLoader, loadGalaxy } from './api'
import { displayName, domainColor, filterGraph, initialFilter, searchIndex, unclassified, type Filter, type Hit, type Scope } from './model'
import { createRenderer } from './renderer'
import type { GalaxyGraph, GalaxyDetail } from './types'
import './galaxy.css'

function useText() {
  const { i18n } = useTranslation()
  const zh = i18n.language.startsWith('zh')
  return { zh, text: (a: string, b: string) => zh ? a : b }
}

export default function OpenGalaxyPage() {
  const { text } = useText()
  const [graph, setGraph] = useState<GalaxyGraph>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    loadGalaxy(controller.signal).then(data => {
      if (!controller.signal.aborted) setGraph(data)
    }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt])
  if (graph) return <Explorer graph={graph} />
  return (
    <section className="grid min-h-80 place-content-center justify-items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center">
      <Orbit className="size-9 text-primary" />
      <h1 className="text-xl font-semibold">OpenGalaxy</h1>
      {failed ? <>
        <p role="alert">{text('星图暂时无法加载，请检查网络后重试。', 'Unable to load the galaxy. Check your connection and try again.')}</p>
        <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" onClick={() => retry(n => n+1)}>{text('重新加载', 'Retry')}</button>
      </> : <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />{text('正在载入三维星图', 'Loading the 3D galaxy')}</p>}
    </section>
  )
}

const minRowHeight = 44

function Directory({ graph, scope, select }: { graph: GalaxyGraph; scope: Scope; select: (i: number) => void }) {
  const { text, zh } = useText()
  const list = useRef<HTMLDivElement>(null)
  const [pageSize, setPageSize] = useState(1)
  // Keep the same entry in view when the panel is resized.
  const [anchor, setAnchor] = useState(0)
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const measure = () => {
      const height = el.getBoundingClientRect().height
      if (height > 0) setPageSize(Math.max(1, Math.floor(height / minRowHeight)))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const ids = scope.shared ? scope.developers : scope.projects
  const pages = Math.max(1, Math.ceil(ids.length / pageSize))
  const page = Math.floor(anchor / pageSize)
  const start = page * pageSize
  return (
    <div className="og-directory">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{scope.shared ? text('多榜贡献者', 'Shared contributors') : text('项目影响力', 'Project OpenRank')}</h2>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <button className="og-icon" aria-label={text('上一页','Previous page')} disabled={!page} onClick={() => setAnchor(start - pageSize)}><ArrowLeft /></button>
          {page+1} / {pages}
          <button className="og-icon" aria-label={text('下一页','Next page')} disabled={page+1 >= pages} onClick={() => setAnchor(start + pageSize)}><ArrowRight /></button>
        </div>
      </div>
      <div ref={list} className="grid min-h-0" style={{ gridTemplateRows: `repeat(${pageSize}, minmax(0, 1fr))` }}>
        {!ids.length && <p className="text-sm text-muted-foreground">{text('无匹配结果，试试清除筛选。','No matches. Try clearing filters.')}</p>}
        {ids.slice(start, start + pageSize).map((index, i) => {
          const node = graph.nodes[index]
          const name = displayName(node, zh)
          return (
            <button className="og-row" key={node.id} onClick={() => select(index)}>
              <span className="min-w-7 text-left text-muted-foreground">{start + i + 1}</span>
              {node.kind === 'project' ? (
                <span aria-hidden="true">
                  <LeaderboardAvatar avatar={inferLabelAvatarUrl(node.id)} displayName={name} sizeClass="size-6" bordered={false} />
                </span>
              ) : <Diamond className="size-3 text-primary" />}
              <span className="min-w-0 flex-1 truncate text-left">{name}</span>
              <strong className="whitespace-nowrap font-mono">{scope.shared ? node.links.length + text(' 个项目',' projects') : node.score?.toFixed(2)}</strong>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Explorer({ graph }: { graph: GalaxyGraph }) {
  const { zh, text } = useText()
  const dark = useTheme().resolvedTheme !== 'light'
  const [filter, setFilter] = useState<Filter>(initialFilter)
  const [selection, setSelection] = useState<{index: number; source?: number}>(() => {
    const id = new URLSearchParams(window.location.search).get('node')
    return { index: id ? graph.nodes.findIndex(n => n.id === id) : -1 }
  })
  const focus = selection.index
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const activeResult = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState<'auto' | 'map' | 'preview'>(focus >= 0 ? 'preview' : 'auto')
  const [attempt, retry] = useState(0)
  const [loaded, setLoaded] = useState<{ index: number; detail?: GalaxyDetail; failed?: boolean }>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const scene = useRef<ReturnType<typeof createRenderer> | null>(null)
  const filters = useMemo(() => searchIndex(graph), [graph])
  const hits = useMemo(() => filters.search(query), [filters, query])
  const scope = useMemo(() => filterGraph(graph, filter), [graph, filter])
  const fetchDetails = useMemo(() => detailLoader(graph), [graph])

  useEffect(() => {
    activeResult.current?.scrollIntoView?.({ block: 'nearest' })
  }, [cursor, query])

  const select = useCallback((index: number) => {
    setSelection(prev => ({ index, source: graph.nodes[prev.index]?.kind === 'project' ? prev.index : undefined }))
    setQuery('')
    setView(current => index >= 0 ? 'preview' : current === 'map' ? 'map' : 'auto')
    const url = new URL(window.location.href)
    if (index < 0) url.searchParams.delete('node')
    else url.searchParams.set('node', graph.nodes[index].id)
    window.history.replaceState(window.history.state, '', url)
  }, [graph])
  useEffect(() => {
    if (!canvas.current || !tip.current) return
    const renderer = createRenderer(canvas.current, graph, tip.current, select)
    scene.current = renderer
    return () => { renderer.destroy(); scene.current = null }
  }, [graph, select])
  useEffect(() => { scene.current?.update({ dark, scope, focus, zh }) }, [dark, scope, focus, zh])
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    if (focus < 0) return
    const controller = new AbortController()
    fetchDetails(focus, controller.signal).then(detail => {
      if (!controller.signal.aborted) setLoaded({ index: focus, detail })
    }).catch(() => { if (!controller.signal.aborted) setLoaded({ index: focus, failed: true }) })
    return () => controller.abort()
  }, [focus, fetchDetails, attempt])

  function update(patch: Partial<Filter>) {
    setFilter(f => ({ ...f, ...patch }))
    select(-1)
  }
  function label(id: string) {
    if (id === unclassified) return text('未分类', 'Unclassified')
    const l = graph.labels[id]
    if (id.endsWith('/cncf')) return 'CNCF'
    return (zh && l.nameZh) || l.name
  }
  function locate(i: number) {
    setView('auto')
    requestAnimationFrame(() => canvas.current?.focus({ preventScroll: true }))
    scene.current?.locate(i)
  }
  function choose(hit: Hit) {
    if (hit.type === 'node') select(hit.index)
    else update({ [hit.type]: hit.id })
  }
  const data = loaded?.index === focus ? loaded : undefined
  const hint = text('拖动旋转 · 点击后滚轮缩放 · WASD 移动 · QE 升降', 'Drag to rotate · Click then scroll to zoom · WASD to move · QE to rise or descend')
  const search = text('搜索项目、@账号、发起方或基金会', 'Find projects, @logins, initiators or foundations')
  const number = (n: number) => n.toLocaleString(zh ? 'zh-CN' : 'en-US')
  const count = (n: number, ch: string, en: string) => number(n) + ' ' + text(ch,en)
  return (
    <section className="og-page" aria-label="OpenGalaxy">
      <header className="og-heading">
        <span className="og-symbol"><Orbit aria-hidden /></span>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1>OpenGalaxy</h1><span>{text('三维开源协作网络', '3D open source collaboration network')}</span>
        </div>
        <div className="og-period">{graph.months[0]} – {graph.months[11]} <span>· {text('近 12 个月累计', '12-month totals')}</span></div>
        <div className="og-actions flex items-center gap-1">
          <button className="og-option og-switch" aria-controls="og-preview" aria-expanded={view === 'preview'}
            onClick={() => setView(view === 'preview' ? 'auto' : 'preview')}>
            {view === 'preview' ? text('星图', 'Map') : focus >= 0 ? text('详情', 'Details') : text('排行', 'Ranking')}
          </button>
          <ThemeToggle />
        </div>
      </header>
      <div className="og-controls">
        <div className="og-search" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setQuery('') }}>
          <Search aria-hidden className="size-4" />
          <input type="search" aria-label={search} placeholder={search} value={query}
            onChange={e => { setQuery(e.target.value); setCursor(0) }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape') setQuery('')
              if (e.key === 'Enter' && hits[cursor]) choose(hits[cursor])
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setCursor(n => (n + hits.length + (e.key === 'ArrowUp' ? -1 : 1)) % (hits.length || 1))
              }
            }} />
          {query.trim() && <div className="og-results">
            {!hits.length && <span>{text('无匹配结果', 'No matches')}</span>}
            {hits.map((hit,i) => {
              const node = hit.type === 'node' ? graph.nodes[hit.index] : undefined
              return <button key={i} ref={cursor === i ? activeResult : undefined} className="og-row" data-active={cursor === i} onMouseDown={e => e.preventDefault()} onClick={() => choose(hit)}>
                <span className="flex-1 truncate text-left">{hit.type === 'node' ? displayName(graph.nodes[hit.index],zh) : label(hit.id)}</span>
                <small>{node ? node.kind === 'project' ? text('项目','Project') : node.platform : hit.type === 'initiator' ? text('发起方','Initiator') : text('基金会','Foundation')}</small>
              </button>
            })}
          </div>}
        </div>
        {(['initiator','foundation'] as const).map(type => {
          const title = type === 'initiator' ? text('全部发起方','All initiators') : text('全部基金会','All foundations')
          const list = type === 'initiator' ? filters.initiators : filters.foundations
          return <select key={type} aria-label={title} value={filter[type]} onChange={e => update({[type]:e.target.value})}>
            <option value="">{title}</option>
            {list.map(id => <option key={id} value={id}>{label(id)}</option>)}
          </select>
        })}
        <button className="og-option" aria-pressed={filter.shared} onClick={() => update({shared:!filter.shared})}><Diamond />{text('多榜贡献者','Shared contributors')}</button>
        <button className="og-option" disabled={!scope.active} onClick={() => update(initialFilter)}>{text('清除筛选','Clear')}</button>
      </div>
      <div className="og-body" data-view={view}>
        <div className="og-map">
          <canvas ref={canvas} tabIndex={0} aria-label={'OpenGalaxy · ' + hint} />
          <div ref={tip} className="og-tooltip" hidden />
          <div className="og-count" aria-live="polite">
            {count(scope.projects.length,'个项目','projects')} · {count(scope.developers.length,'位贡献者','contributors')} · {count(scope.contributions,'条贡献边','links')}
          </div>
          <div className="og-tools">
            <button className="og-icon" title={text('缩小','Zoom out')} onClick={() => scene.current?.zoom(.78)}><Minus /></button>
            <button className="og-icon" title={text('复位视角','Reset view')} onClick={() => scene.current?.reset()}><RotateCcw /></button>
            <button className="og-icon" title={text('放大','Zoom in')} onClick={() => scene.current?.zoom(1.3)}><Plus /></button>
            <button className="og-icon" title={text('展开或收起星图','Expand or collapse galaxy')} aria-pressed={view === 'map'} onClick={() => setView(view === 'map' ? 'auto' : 'map')}><Maximize /></button>
          </div>
          <span className="og-hint">{hint}</span>
        </div>
        <aside id="og-preview" ref={panel} className={focus >= 0 ? 'dark-scrollbar' : 'og-ranking'} aria-label={text('星图快览','Galaxy preview')}>
          {focus >= 0 ? <>
            {!scope.mask[focus] && <p className="mb-2 text-xs text-muted-foreground">{text('当前节点在筛选范围外','Outside current filters')}</p>}
            <GalaxyDetails graph={graph} index={focus} sourceProject={selection.source} detail={data?.detail} error={!!data?.failed}
              onRetry={() => { setLoaded(undefined); retry(n => n+1) }} onClose={() => select(-1)} onLocate={() => locate(focus)} onSelect={select} />
          </> : <Directory key={JSON.stringify(filter)} graph={graph} scope={scope} select={select} />}
        </aside>
        <footer>
          <div className="og-key">
            <span>◎ {text('项目','Project')}</span>
            <span>• {text('贡献者','Contributor')}</span>
            <span><i className="og-edge" />{text('项目关联','Project ties')}</span>
            <span><i className="og-edge og-credit" />{text('开发者贡献','Contributions')}</span>
            <span className="ml-auto">{text('节点大小按全域 OpenRank · 每项目 Top 20','Size by global OpenRank · Top 20 per project')}</span>
          </div>
          <div className="og-domains" role="group" aria-label={text('技术领域','Technology domains')}>
            {filters.domains.map(id => {
              const active = filter.domains.includes(id)
              return <button key={id} aria-pressed={active} onClick={() => update({domains:active ? filter.domains.filter(d => d !== id) : [...filter.domains,id]})}>
                <i style={{background:domainColor(id,dark)}} />{label(id)}
              </button>
            })}
          </div>
          <p>{text('项目细线表示共同活跃关系，概览每个项目最多两条，选中后突出最强的八条。','Thin lines show shared activity. Up to two per project in overview, eight strongest on selection.')}</p>
        </footer>
      </div>
    </section>
  )
}

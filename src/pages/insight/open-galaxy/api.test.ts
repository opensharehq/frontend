// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest'
import { detailLoader, GALAXY_BASE, loadGalaxy } from './api'
import { displayName, domainColor, filterGraph, initialFilter, searchIndex, unclassified } from './model'

const version = '2026-11-0123456789abcdef'
const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2025, 11 + i)).toISOString().slice(0, 7))
const initiator = ':companies/360'
const foundation = ':foundations/cncf'
const cloud = ':technology/cloud_native'
const db = ':technology/database'
const signal = new AbortController().signal
const options = { credentials: 'omit', signal }

function snapshot() {
  const project = {
    id: ':projects/alpha', name: 'Alpha', nameZh: '阿尔法', score: 2, position: [1, 2, 3],
    initiators: [initiator], foundations: [foundation], domains: [cloud, db], overlap: false,
    nearby: [1], contributors: [[1, 3.2], [0, 1.5]],
  }
  return {
    manifest: {
      schema: 1, version, months: [...months], buckets: 2,
      counts: { projects: 3, developers: 2, contributions: 3, overview: 1 },
    },
    graph: {
      labels: {
        [initiator]: { name: '360', nameZh: '三六零' },
        [foundation]: { name: 'CNCF', nameZh: '云原生基金会' },
        [cloud]: { name: 'Cloud Native', nameZh: '云原生' },
        [db]: { name: 'Database', nameZh: '数据库' },
      },
      projects: [
        project,
        { ...project, id: ':projects/beta', name: '360Kit', nameZh: '', domains: [], foundations: [], nearby: [0], contributors: [[0, 7.1]] },
        { ...project, id: ':projects/gamma', name: 'Gamma360', nameZh: '', initiators: [], domains: [db], nearby: [], contributors: [], score: 0.001 },
      ],
      developers: [
        ['GitHub', '52', 'Alpha', null, 4, 5, 6],
        ['AtomGit', '52', 'Other', 0, 7, 8, 9],
      ],
      overview: [[0, 1]],
    },
  }
}

function mockSnapshot({ manifest, graph } = snapshot()) {
  return vi.spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('Unexpected network request'))
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(Response.json(graph))
}

afterEach(() => { vi.restoreAllMocks() })

describe('OpenGalaxy snapshot', () => {
  it('loads a versioned graph without credentials and converts local developer IDs to shared links', async () => {
    const request = mockSnapshot()
    const graph = await loadGalaxy(signal)
    expect(request.mock.calls).toEqual([
      [GALAXY_BASE + 'manifest.json', options],
      [GALAXY_BASE + version + '/graph.json', options],
    ])
    expect(graph).toMatchObject({ version, months, buckets: 2, overview: [[0, 1]] })
    const [alpha, , isolated, github, atomgit] = graph.nodes
    expect(isolated).toMatchObject({ score: 0.001, links: [] })
    expect(alpha.links).toEqual([
      { project: 0, developer: 4, rank: 1, score: 3.2 },
      { project: 0, developer: 3, rank: 2, score: 1.5 },
    ])
    expect(github).toMatchObject({ id: 'GitHub:52', score: null, position: [4, 5, 6] })
    expect(atomgit).toMatchObject({ id: 'AtomGit:52', score: 0, position: [7, 8, 9] })
    expect(github.links.map(link => link.project)).toEqual([1, 0])
    expect(github.links[1]).toEqual(alpha.links[1])
    expect(atomgit.links).toEqual([alpha.links[0]])
  })

  it.each([
    { schema: 2 }, { version: '../other' }, { months: months.slice(1) },
    { months: [...months.slice(0, -1), '2026-13'] }, { buckets: 0 },
  ])('rejects malformed metadata before fetching the graph (%o)', async patch => {
    const data = snapshot()
    Object.assign(data.manifest, patch)
    const request = mockSnapshot(data)
    await expect(loadGalaxy(signal)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it.each([
    { months: [...months].reverse() },
    { months: [months[1], ...months.slice(1)] },
    { version: '2026-10-0123456789abcdef' },
  ])('rejects a non-contiguous or mismatched snapshot window (%o)', async patch => {
    const data = snapshot()
    Object.assign(data.manifest, patch)
    mockSnapshot(data)
    await expect(loadGalaxy(signal)).rejects.toThrow()
  })

  it.each(['projects', 'developers', 'contributions', 'overview'] as const)('checks the %s count', async field => {
    const data = snapshot()
    data.manifest.counts[field]++
    mockSnapshot(data)
    await expect(loadGalaxy(signal)).rejects.toThrow()
  })

  const invalid: [string, (graph: ReturnType<typeof snapshot>['graph']) => void][] = [
    ['unknown project', g => { g.overview[0] = [0, 3] }],
    ['self edge', g => { g.overview[0] = [0, 0] }],
    ['invalid neighbor', g => { g.projects[0].nearby = [3] }],
    ['self neighbor', g => { g.projects[1].nearby = [1] }],
    ['unknown developer', g => { g.projects[0].contributors[0][0] = 2 }],
    ['repeated contributor', g => { g.projects[0].contributors[0][0] = 0 }],
    ['duplicate project ID', g => { g.projects[1].id = g.projects[0].id }],
    ['duplicate platform and actor ID', g => { g.developers[1][0] = 'GitHub' }],
    ['zero influence project', g => { g.projects[0].score = 0 }],
    ['zero contribution', g => { g.projects[0].contributors[0][1] = 0 }],
    ['missing initiator metadata', g => { g.projects[0].initiators = [':companies/missing'] }],
    ['missing foundation metadata', g => { g.projects[0].foundations = [':foundations/missing'] }],
    ['missing domain metadata', g => { g.projects[0].domains = [':technology/missing'] }],
    ['missing coordinate', g => { g.projects[0].position.pop() }],
  ]
  it.each(invalid)('rejects %s', async (_, corrupt) => {
    const data = snapshot()
    corrupt(data.graph)
    mockSnapshot(data)
    await expect(loadGalaxy(signal)).rejects.toThrow()
  })
})

describe('OpenGalaxy detail buckets', () => {
  const detail = { openrank: months.map((_, i) => i || null), activity: months.map(() => 0) }

  it('caches by bucket inside one version and resolves each entity by ID', async () => {
    const request = mockSnapshot()
    const graph = await loadGalaxy(signal)
    const first = detailLoader(graph)
    const nextVersion = '2026-11-fedcba9876543210'
    const next = detailLoader({ ...graph, version: nextVersion })
    request.mockResolvedValueOnce(Response.json({
      ':projects/alpha': detail, 'AtomGit:52': { ...detail, contributions: { ':projects/alpha': detail.activity } },
    })).mockResolvedValueOnce(Response.json({ ':projects/alpha': { ...detail, description: 'Revised' } }))
    expect(await first(0, signal)).toEqual(detail)
    expect((await first(4, signal)).contributions?.[':projects/alpha']).toEqual(detail.activity)
    expect((await next(0, signal)).description).toBe('Revised')
    expect((await first(0, signal)).description).toBeUndefined()
    expect(request.mock.calls.slice(2)).toEqual([
      [GALAXY_BASE + version + '/details/0.json', options],
      [GALAXY_BASE + nextVersion + '/details/0.json', options],
    ])
  })

  it('allows retry after cancellation, HTTP errors and invalid series, and rejects missing IDs', async () => {
    const request = mockSnapshot()
    const load = detailLoader(await loadGalaxy(signal))
    request.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ 'GitHub:52': { ...detail, activity: [1] } }))
      .mockResolvedValueOnce(Response.json({ 'GitHub:52': detail }))
    await expect(load(3, signal)).rejects.toMatchObject({ name: 'AbortError' })
    await expect(load(3, signal)).rejects.toThrow('404')
    await expect(load(3, signal)).rejects.toThrow()
    expect(await load(3, signal)).toEqual(detail)
    await expect(load(1, signal)).rejects.toThrow('Missing OpenGalaxy details')
    expect(request).toHaveBeenLastCalledWith(GALAXY_BASE + version + '/details/1.json', options)
  })
})

describe('OpenGalaxy local discovery', () => {
  it('supports Chinese names, numeric labels, and account-only lookup across platforms', async () => {
    mockSnapshot()
    const graph = await loadGalaxy(signal)
    const { search, domains, initiators, foundations } = searchIndex(graph)
    expect(search(' 阿尔法 ')).toEqual([{ type: 'node', index: 0 }])
    expect(search('三六零')).toEqual([{ type: 'initiator', id: initiator }])
    expect(search('360')).toEqual([
      { type: 'initiator', id: initiator }, { type: 'node', index: 1 }, { type: 'node', index: 2 },
    ])
    expect(search('云原生基金会')).toEqual([{ type: 'foundation', id: foundation }])
    expect(search(' @ALpHa ')).toEqual([{ type: 'node', index: 3 }])
    expect(search('@52')).toEqual([{ type: 'node', index: 3 }, { type: 'node', index: 4 }])
    expect(search('AtomGit:52')).toEqual([{ type: 'node', index: 4 }])
    expect(search('@')).toEqual([])
    expect(initiators).toEqual([initiator])
    expect(foundations).toEqual([foundation])
    expect(domains).toEqual([cloud, db, unclassified])
    expect(displayName(graph.nodes[0], true)).toBe('阿尔法')
    expect(displayName(graph.nodes[1], true)).toBe('360Kit')
    expect(displayName(graph.nodes[3], false)).toBe('@Alpha')
  })

  it('intersects filters, unions domains, and keeps unmatched nodes in the mask', async () => {
    mockSnapshot()
    const graph = await loadGalaxy(signal)
    const full = filterGraph(graph, initialFilter)
    expect(full).toMatchObject({ projects: [0, 1, 2], developers: [4, 3], contributions: 3, active: false })
    const scoped = filterGraph(graph, { ...initialFilter, initiator, foundation, domains: [db] })
    expect(scoped).toMatchObject({ projects: [0], developers: [4, 3], contributions: 2, active: true })
    expect([...scoped.mask]).toEqual([1, 0, 0, 1, 1])
    expect(filterGraph(graph, { ...initialFilter, domains: [cloud, unclassified] }).projects).toEqual([0, 1])
    expect(filterGraph(graph, { ...initialFilter, domains: [unclassified] }).projects).toEqual([1])
    expect(filterGraph(graph, { ...initialFilter, foundation, domains: [unclassified] }).projects).toEqual([])
    expect(domainColor('unknown', true)).toEqual(domainColor(unclassified, true))
    expect(domainColor(':technology/new_domain', true)).not.toEqual(domainColor(unclassified, true))
    expect(domainColor(db, false)).not.toEqual(domainColor(db, true))
  })

  it('counts each multi-board account once and only its in-scope contributions', async () => {
    mockSnapshot()
    const graph = await loadGalaxy(signal)
    const shared = filterGraph(graph, { ...initialFilter, shared: true })
    expect(shared).toMatchObject({ shared: true, developers: [3], contributions: 2 })
    const scoped = filterGraph(graph, { ...initialFilter, foundation, shared: true })
    expect(scoped).toMatchObject({ projects: [0, 2], developers: [3], contributions: 1 })
    expect([...scoped.mask]).toEqual([1, 0, 1, 1, 0])
  })
})

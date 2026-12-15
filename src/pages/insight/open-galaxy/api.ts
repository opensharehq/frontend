import { z } from 'zod'
import type { GalaxyDetail, GalaxyGraph, GalaxyLink, GalaxyNode } from './types'

export const GALAXY_BASE = 'https://selfoss.open-digger.cn/openshare/open_galaxy/'
const index = z.number().int().nonnegative()
const manifestSchema = z.object({
  schema: z.literal(1),
  version: z.string().regex(/^\d{4}-\d{2}-[a-f0-9]{16}$/),
  months: z.array(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)).length(12),
  buckets: z.number().int().positive(),
  counts: z.object({ projects: index, developers: index, contributions: index, overview: index }),
})
const label = z.object({ name: z.string(), nameZh: z.string() })
const graphSchema = z.object({
  labels: z.record(z.string(), label),
  projects: z.array(label.extend({
    id: z.string().startsWith(':'), score: z.number().positive(), position: z.tuple([z.number(), z.number(), z.number()]),
    initiators: z.array(z.string()), foundations: z.array(z.string()), domains: z.array(z.string()),
    overlap: z.boolean(), nearby: z.array(index).max(8),
    contributors: z.array(z.tuple([index, z.number().positive()])).max(20),
  })).nonempty(),
  developers: z.array(z.tuple([z.string(), z.string().regex(/^\d+$/), z.string(), z.number().nullable(), z.number(), z.number(), z.number()])),
  overview: z.array(z.tuple([index, index])),
})
const series = z.array(z.number().nullable()).length(12)
const detailSchema = z.object({
  openrank: series, activity: series,
  description: z.string().optional(), descriptionZh: z.string().optional(),
  participants: series.optional(), items: series.optional(),
  contributions: z.record(z.string(), series).optional(),
})
const detailsSchema = z.record(z.string(), detailSchema)

async function read(path: string, signal: AbortSignal) {
  const response = await fetch(GALAXY_BASE + path, { signal, credentials: 'omit' })
  if (!response.ok) throw new Error(`OpenGalaxy HTTP ${response.status}`)
  return response.json() as Promise<unknown>
}

export async function loadGalaxy(signal: AbortSignal): Promise<GalaxyGraph> {
  const { version, months, buckets, counts } = manifestSchema.parse(await read('manifest.json', signal))
  const monthNumbers = months.map(m => Number(m.slice(0, 4)) * 12 + Number(m.slice(5)))
  if (!version.startsWith(months[11]) || monthNumbers.some((n,i) => n !== monthNumbers[0] + i)) {
    throw Error('Invalid OpenGalaxy window')
  }
  const { projects, developers, overview, labels } = graphSchema.parse(await read(version + '/graph.json', signal))
  const size = projects.length
  if (size !== counts.projects || developers.length !== counts.developers || counts.overview !== overview.length
    || overview.some(([a, b]) => a >= size || b >= size || a === b)) throw Error('Invalid OpenGalaxy graph')
  const nodes: GalaxyNode[] = projects.map(({ contributors: _contributors, ...p }, i) => {
    if ([...p.initiators, ...p.foundations, ...p.domains].some(id => !labels[id])) throw Error('Missing label')
    if (p.nearby.some(n => n === i || n >= size)) throw Error('Invalid project association')
    return { ...p, kind: 'project', links: [] }
  })
  for (const [platform, actorId, name, score, x, y, z] of developers) {
    nodes.push({ id: platform + ':' + actorId, kind: 'developer', name, platform, actorId, score, position: [x, y, z], links: [] })
  }
  let count = 0
  projects.forEach(({ contributors }, project) => {
    const seen = new Set<number>()
    contributors.forEach(([local, score], rank) => {
      if (local >= developers.length || seen.has(local)) throw Error('Invalid contributor')
      seen.add(local)
      const link: GalaxyLink = { project, developer: size + local, rank: rank + 1, score }
      nodes[project].links.push(link)
      nodes[link.developer].links.push(link)
      count++
    })
  })
  if (count !== counts.contributions || new Set(nodes.map(n => n.id)).size !== nodes.length) throw Error('Invalid node counts')
  for (let i = size; i < nodes.length; i++) nodes[i].links.sort((a, b) => b.score - a.score)
  return { version, months, buckets, labels, nodes, overview }
}

// Keep the cache scoped to a single snapshot. A stale request can never replace another node's data.
export function detailLoader(graph: GalaxyGraph) {
  const cache = new Map<number, Record<string, GalaxyDetail>>()
  return async (index: number, signal: AbortSignal) => {
    const bucket = index % graph.buckets
    let data = cache.get(bucket)
    if (!data) {
      data = detailsSchema.parse(await read(`${graph.version}/details/${bucket}.json`, signal))
      if (cache.size >= 8) cache.delete(cache.keys().next().value!)
      cache.set(bucket, data)
    }
    const detail = data[graph.nodes[index].id]
    if (!detail) throw Error('Missing OpenGalaxy details')
    return detail
  }
}

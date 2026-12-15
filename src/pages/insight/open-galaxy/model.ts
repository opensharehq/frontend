import type { GalaxyGraph, GalaxyNode } from './types'

export const unclassified = 'unclassified'
export const colors: Record<string, [string, string]> = {
  cloud_native: ['#096ab3', '#58bcff'], agentic_ai: ['#8152da', '#b49aff'],
  database: ['#c05d05', '#ffad55'], big_data: ['#008b80', '#37dec1'],
  development_tools: ['#2a93ae', '#91dfff'], programming_language: ['#a8860b', '#ffdd67'],
  blockchain: ['#779223', '#c1e665'], iot: ['#c34786', '#fc91c8'],
  operating_system: ['#248939', '#6ee597'], web_frameworks: ['#3461da', '#799bff'],
  unclassified: ['#71859c', '#94a7bf'],
}
export function domainColor(domain: string, dark: boolean) {
  const key = domain.split('/').pop()!
  if (Object.prototype.hasOwnProperty.call(colors, key)) return colors[key][dark ? 1 : 0]
  if (!domain.startsWith(':technology/')) return colors.unclassified[dark ? 1 : 0]
  // New domains can arrive in a snapshot before the frontend has a curated color.
  let hash = 0
  for (const char of domain) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  return 'hsl(' + hash % 360 + (dark ? ' 78% 73%)' : ' 64% 38%)')
}
export function displayName(n: GalaxyNode, zh: boolean) {
  return n.kind === 'project' ? (zh && n.nameZh) || n.name : '@' + n.name
}
export type Filter = { initiator: string; foundation: string; domains: string[]; shared: boolean }
export const initialFilter: Filter = { initiator: '', foundation: '', domains: [], shared: false }

export function filterGraph(graph: GalaxyGraph, filter: Filter) {
  const mask = new Uint8Array(graph.nodes.length)
  const projects: number[] = [], developers: number[] = []
  let contributions = 0
  graph.nodes.forEach((n, i) => {
    if (n.kind !== 'project' || (filter.initiator && !n.initiators.includes(filter.initiator))
      || (filter.foundation && !n.foundations.includes(filter.foundation))
      || (filter.domains.length && !filter.domains.some(d => n.domains.length ? n.domains.includes(d) : d === unclassified))) return
    mask[i] = 1
    projects.push(i)
    for (const { developer } of n.links) {
      if (filter.shared && graph.nodes[developer].links.length < 2) continue
      contributions++
      if (!mask[developer]) developers.push(developer)
      mask[developer] = 1
    }
  })
  if (filter.shared) developers.sort((a,b) => graph.nodes[b].links.length - graph.nodes[a].links.length)
  return { mask, projects, developers, contributions, shared: filter.shared, active: !!(filter.initiator || filter.foundation || filter.domains.length || filter.shared) }
}

export type Scope = ReturnType<typeof filterGraph>
export type Hit = { type: 'node'; index: number } | { type: 'initiator' | 'foundation'; id: string }
export function searchIndex(graph: GalaxyGraph) {
  const initiators = new Set<string>(), foundations = new Set<string>(), domains = new Set<string>()
  const rows: { hit: Hit; names: string[] }[] = []
  graph.nodes.forEach((n, index) => {
    if (n.kind === 'project') {
      n.initiators.forEach(id => initiators.add(id))
      n.foundations.forEach(id => foundations.add(id))
      if (!n.domains.length) domains.add(unclassified)
      n.domains.forEach(id => domains.add(id))
    }
    rows.push({ hit: { type: 'node', index }, names: [n.name, n.id, n.kind === 'project' ? n.nameZh : n.actorId].map(s => s.toLowerCase()) })
  })
  function tags(items: Set<string>, type: 'initiator' | 'foundation') {
    for (const id of items) {
      const label = graph.labels[id]
      rows.push({ hit: { type, id }, names: [id, id.split('/').pop()!, label.name, label.nameZh].map(s => s.toLowerCase()) })
    }
    return [...items].sort((a,b) => graph.labels[a].name.localeCompare(graph.labels[b].name))
  }
  function search(text: string): Hit[] {
    const needle = text.trim().toLowerCase()
    const term = needle.replace(/^@/, '')
    if (!term) return []
    const exact: Hit[] = [], prefix: Hit[] = [], partial: Hit[] = []
    for (const { hit, names } of rows) {
      if (needle.startsWith('@') && (hit.type !== 'node' || graph.nodes[hit.index].kind !== 'developer')) continue
      if (names.includes(term)) exact.push(hit)
      else if (prefix.length < 8 && names.some(s => s.startsWith(term))) prefix.push(hit)
      else if (partial.length < 8 && names.some(s => s.includes(term))) partial.push(hit)
    }
    return [...exact, ...prefix, ...partial].slice(0, 8)
  }
  return { initiators: tags(initiators, 'initiator'), foundations: tags(foundations, 'foundation'), domains: [...domains].sort(), search }
}

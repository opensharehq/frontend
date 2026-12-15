export type Point = [number, number, number]
export type Series = (number | null)[]
export interface GalaxyLabel { name: string; nameZh: string }
export interface GalaxyLink { project: number; developer: number; rank: number; score: number }
interface BaseNode {
  id: string
  name: string
  score: number | null
  position: Point
  links: GalaxyLink[]
}
export type GalaxyNode = BaseNode & ({
  kind: 'project'
  nameZh: string
  domains: string[]
  initiators: string[]
  foundations: string[]
  overlap: boolean
  nearby: number[]
} | {
  kind: 'developer'
  platform: string
  actorId: string
})
export interface GalaxyGraph {
  version: string
  months: string[]
  buckets: number
  labels: Record<string, GalaxyLabel>
  nodes: GalaxyNode[]
  overview: [number, number][]
}
export interface GalaxyDetail {
  openrank: Series
  activity: Series
  participants?: Series
  items?: Series
  description?: string
  descriptionZh?: string
  contributions?: Record<string, Series>
}

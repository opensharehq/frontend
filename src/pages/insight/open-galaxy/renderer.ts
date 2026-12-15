import { attachCamera, type Projection } from './camera'
import { displayName, domainColor, type Scope } from './model'
import type { GalaxyGraph, GalaxyNode } from './types'

type View = { focus: number; scope: Scope; dark: boolean; zh: boolean }
type Box = { left: number; right: number; y: number; i: number }
const tau = Math.PI * 2
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

function percentile(nodes: GalaxyNode[], kind: GalaxyNode['kind']) {
  const values = nodes.filter(n => n.kind === kind && n.score).map(n => n.score!).sort((a,b) => a - b)
  return Math.log1p(values[Math.ceil(values.length * .99) - 1] || 1)
}

// Static positions, projected on demand. Neither hover nor animation rebuilds the React tree.
export function createRenderer(canvas: HTMLCanvasElement, graph: GalaxyGraph, tooltip: HTMLDivElement, select: (i: number) => void) {
  const ctx = canvas.getContext('2d')!
  const { nodes, overview } = graph
  const projectCap = percentile(nodes, 'project'), userCap = percentile(nodes, 'developer')
  const projectCount = nodes.findIndex(n => n.kind === 'developer')
  const size = projectCount < 0 ? nodes.length : projectCount
  const base = nodes.map(n => {
    const project = n.kind === 'project'
    const t = Math.min(1, Math.log1p(n.score ?? 0) / (project ? projectCap : userCap))
    return project ? Math.sqrt(1 + 24 * t) : Math.sqrt(.14 + 1.26 * t)
  })
  const radii = new Float32Array(nodes.length)
  const visible = new Uint8Array(nodes.length)
  const boxes: Box[] = []
  const highlights = new Set<number>(), neighbors = new Set<number>()
  let view: View, projection: Projection, hover = -1
  let palettes: string[][] = []

  function pick(px: number, py: number) {
    for (const b of boxes) if (px >= b.left && px <= b.right && Math.abs(py - b.y) < 10) return b.i
    if (!projection) return -1
    const { x, y, near } = projection
    let best = 1, result = -1
    for (let i = 0; i < nodes.length; i++) {
      if (!visible[i] || (i >= size && near < .2 && !highlights.has(i) && !view.scope.shared)) continue
      const r = radii[i] + (i < size || highlights.has(i) ? 4 : 2)
      const d = ((x[i] - px) ** 2 + (y[i] - py) ** 2) / (r * r)
      if (d < best) { result = i; best = d }
    }
    return result
  }

  function mouse(i: number, x: number, y: number) {
    if (hover !== i) {
      hover = i
      canvas.style.cursor = i >= 0 ? 'pointer' : 'grab'
      tooltip.hidden = i < 0
      if (i >= 0) {
        const n = nodes[i], project = n.kind === 'project'
        const label = displayName(n, view.zh) + (project ? '' : ' · ' + n.platform)
        const edge = n.links.find(l => l.project === view.focus || l.developer === view.focus)
        const score = edge && view.focus !== i
          ? '#' + edge.rank + ' · ' + (view.zh ? '贡献度 ' : 'Contribution ') + edge.score.toFixed(1)
          : 'OpenRank ' + (n.score?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? '—')
        tooltip.textContent = label + '  ·  ' + score
      }
      camera.redraw()
    }
    if (i >= 0) {
      tooltip.style.left = Math.max(4, Math.min(x + 14, projection.width - tooltip.offsetWidth - 5)) + 'px'
      tooltip.style.top = Math.max(4, y - tooltip.offsetHeight - 10) + 'px'
    }
  }

  function draw(p: Projection) {
    if (!view) return
    projection = p
    const { x, y, depth, scale, width, height, near } = p
    const { focus, scope, dark } = view
    const active = nodes[focus]
    const accent = dark ? '#6af4b1' : '#008752'
    const light = dark ? '#a1d7ff' : '#164fb7'
    const muted = dark ? '#c6def7' : '#4a6682'
    const factor = clamp(Math.min(width, height) / 670, .54, 1.18)
    ctx.clearRect(0, 0, width, height)
    for (let i = 0; i < nodes.length; i++) {
      visible[i] = +(depth[i] > 0 && x[i] >= -24 && x[i] < width + 24 && y[i] >= -24 && y[i] < height + 24)
      if (!visible[i]) continue
      const k = base[i] * factor * scale[i]
      radii[i] = i < size ? Math.max(1.2, k * (.8 + near * .2)) : Math.max(.43, k)
    }

    function line(a: number, b: number) {
      if (depth[a] <= 0 || depth[b] <= 0 || (!visible[a] && !visible[b])) return
      ctx.moveTo(x[a], y[a]); ctx.lineTo(x[b], y[b])
    }
    function stroke(color: string, alpha: number, width: number) {
      ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.stroke()
    }
    function dot(i: number, r: number) {
      ctx.beginPath(); ctx.arc(x[i], y[i], r, 0, tau)
    }
    ctx.beginPath()
    for (const [a,b] of overview) {
      if ((a === focus && neighbors.has(b)) || (b === focus && neighbors.has(a))) continue
      if (scope.mask[a] && scope.mask[b]) line(a,b)
    }
    stroke(dark ? '#99bcff' : '#4167bb', active ? .36 : .48, .62)
    ctx.beginPath()
    for (const i of scope.projects) {
      if (i === focus) continue
      for (const { developer: j } of nodes[i].links) {
        if (!scope.mask[j] || j === focus) continue
        if (!scope.shared && nodes[j].links.length > 1 && (near < .5 || Math.abs(x[i]-x[j]) + Math.abs(y[i]-y[j]) > 135)) continue
        line(i, j)
      }
    }
    stroke(muted, .11 + near * .08, .55)
    ctx.fillStyle = muted
    for (let i = size; i < nodes.length; i++) {
      if (!visible[i] || highlights.has(i)) continue
      const r = radii[i]
      ctx.globalAlpha = !scope.mask[i] ? .075 : scope.shared ? .93 : .33 + .2 * near
      if (r < 1.45 && !scope.shared) {
        ctx.fillRect(x[i] - r, y[i] - r, r * 2, r * 2)
      } else if (nodes[i].score === null) {
        dot(i,r); stroke(muted, ctx.globalAlpha, .8)
      } else {
        dot(i,r); ctx.fill()
      }
    }
    ctx.beginPath()
    if (active?.kind === 'project') for (const j of neighbors) if (scope.mask[j]) line(focus, j)
    stroke(light, .88, .88)
    ctx.beginPath()
    if (active) for (const l of active.links) line(l.project, l.developer)
    stroke(accent, .9, 1.05)

    const border = dark ? '#0d1d31' : '#ffffff'
    // Thin out the overview without shrinking hit targets or losing multi-domain markers.
    const projectScale = .75 + .25 * near
    function project(i: number) {
      const hot = highlights.has(i) || hover === i, r = radii[i] * projectScale, palette = palettes[i]
      const opacity = hot ? 1 : !scope.mask[i] ? .16 : neighbors.has(i) ? 1 : clamp(.82 * scale[i], .43, 1)
      ctx.fillStyle = palette[0]
      if (r > 2.2) {
        ctx.globalAlpha = opacity * (dark ? .115 : .08)
        dot(i, r * 2.1); ctx.fill()
      }
      ctx.globalAlpha = opacity
      dot(i, r); ctx.fill()
      if (r > 2.5) stroke(border, opacity * .9, .7)
      if (palette.length > 1 && (radii[i] > 2 || hot)) {
        const step = tau / palette.length
        palette.forEach((color, j) => {
          ctx.beginPath(); ctx.arc(x[i], y[i], r + projectScale, step * j + .065, step * (j + 1) - .065)
          stroke(color, opacity, 1.5 * projectScale)
        })
      }
      if (hot || (scope.mask[i] && (neighbors.has(i) || (scope.active && !scope.shared)))) {
        dot(i, r + (hot ? 4 : 2.2))
        stroke(hot ? accent : neighbors.has(i) ? light : dark ? '#eefaff' : '#285f74', .95, hot ? 1.7 : 1)
      }
    }
    for (let i = 0; i < size; i++) if (visible[i] && i !== focus) project(i)
    if (focus >= 0 && focus < size && visible[focus]) project(focus)
    ctx.fillStyle = accent
    ctx.globalAlpha = 1
    for (const i of highlights) {
      if (i < size || !visible[i]) continue
      const r = Math.max(1.6, radii[i]+.9)
      dot(i, r); ctx.fill()
      if (nodes[i].links.length > 1) {
        const d = r + 2
        ctx.beginPath(); ctx.moveTo(x[i] - d, y[i]); ctx.lineTo(x[i], y[i] - d)
        ctx.lineTo(x[i] + d, y[i]); ctx.lineTo(x[i], y[i] + d); ctx.closePath()
        stroke(accent, 1, 1)
      }
    }
    if (hover >= size || focus >= size) {
      for (const i of [focus,hover]) if (i >= size && visible[i]) { dot(i,radii[i] + 4.5); stroke(accent,1,1.4) }
    }
    ctx.globalAlpha = 1
    drawLabels(p, accent, light)
  }

  function drawLabels({x,y,width,height,near}: Projection, accent: string, light: string) {
    const { focus, scope, dark, zh } = view
    const priority = new Set([focus, ...neighbors, ...highlights])
    const cap = clamp(Math.round(width / 37), 7, 30)
    boxes.length = 0
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    function label(i: number) {
      if (i < 0 || !visible[i] || (!highlights.has(i) && !scope.mask[i]) || (i >= size && i !== focus && near < .65)) return
      const hot = highlights.has(i)
      ctx.font = (priority.has(i) ? '600 ' : '500 ') + (focus === i ? '13' : '11.5') + 'px system-ui,sans-serif'
      const name = displayName(nodes[i], zh)
      const w = ctx.measureText(name).width + 10, r = radii[i]
      if (w > width - 10) return
      for (const [cx, cy] of [[x[i],y[i]+r+14],[x[i],y[i]-r-14],[x[i]+w/2+r+5,y[i]],[x[i]-w/2-r-5,y[i]]]) {
        if (cy < 48 || cy > height - 52) continue
        const left = clamp(cx - w/2, 4, width-w-4), right = left + w
        if (boxes.some(b => left < b.right + 3 && right > b.left - 3 && Math.abs(cy - b.y) < 21)) continue
        if (i !== focus && focus >= 0 && x[focus] > left - 6 && x[focus] < right + 6 && Math.abs(cy-y[focus]) < 17) continue
        boxes.push({ left, right, y: cy, i })
        ctx.beginPath(); ctx.roundRect(left, cy - 9, w, 18, 4)
        ctx.fillStyle = dark ? '#0b192ee8' : '#ffffffeb'; ctx.fill()
        ctx.fillStyle = hot ? accent : neighbors.has(i) ? light : dark ? '#ebf3ff' : '#1d3042'
        ctx.fillText(name, left + w/2, cy)
        break
      }
    }
    for (const i of priority) {
      if (boxes.length >= Math.min(12,cap)) break
      label(i)
    }
    for (const i of scope.projects) {
      if (boxes.length >= cap) break
      if (!priority.has(i)) label(i)
    }
  }

  const camera = attachCamera(canvas, nodes.map(n => n.position), { draw, hover: mouse, select, pick })
  return {
    ...camera,
    update(next: View) {
      if (view?.dark !== next.dark) {
        palettes = nodes.slice(0,size).map(n => n.kind === 'project'
          ? (n.domains.length ? n.domains : ['unclassified']).map(d => domainColor(d,next.dark)) : [])
      }
      view = next
      mouse(-1,0,0)
      highlights.clear(); neighbors.clear()
      const active = nodes[view.focus]
      if (active) {
        highlights.add(view.focus)
        for (const l of active.links) { highlights.add(l.project); highlights.add(l.developer) }
        if (active.kind === 'project') active.nearby.forEach(i => neighbors.add(i))
      }
      camera.redraw()
    },
  }
}

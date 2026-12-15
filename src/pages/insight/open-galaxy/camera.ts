import type { Point } from './types'

export interface Projection {
  x: Float32Array
  y: Float32Array
  depth: Float32Array
  scale: Float32Array
  width: number
  height: number
  near: number
}

interface CameraCallbacks {
  draw: (projection: Projection) => void
  pick: (x: number, y: number) => number
  hover: (index: number, x: number, y: number) => void
  select: (index: number) => void
}

// Keep the full-graph fit and node size reference independent of the opening zoom.
const fitDistance = 2.8
const home = { yaw: 0, pitch: 0, x: -.08, y: -.06, z: fitDistance / 1.66, pivot: [0, 0, 0] as Point }
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
const moveKeys = new Set(['w', 'a', 's', 'd', 'q', 'e'])
type Pixel = [number, number]

/** Projects into CSS pixels. All four buffers are reused across draws. */
export function attachCamera(canvas: HTMLCanvasElement, positions: Point[], callbacks: CameraCallbacks) {
  const ctx = canvas.getContext('2d')
  const controller = new AbortController()
  const { signal } = controller
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const projection: Projection = {
    x: new Float32Array(positions.length), y: new Float32Array(positions.length),
    depth: new Float32Array(positions.length), scale: new Float32Array(positions.length),
    width: 0, height: 0, near: 0,
  }
  let camera = { ...home }
  let flight: { start: number; from: typeof home; to: Point } | null = null
  let focal = 1
  let frame: number | null = null
  let lastTime = 0
  const down = new Set<string>()
  const velocity: Point = [0, 0, 0]
  let fast = false
  const pointers = new Map<number, Pixel>()
  let origin: Pixel = [0, 0]
  let dragged = false
  const touchAction = canvas.style.touchAction
  canvas.style.touchAction = 'none'

  function draw() {
    const { x, y, depth, scale, width, height } = projection
    if (!width || !height) return
    const c = Math.cos(camera.yaw), s = Math.sin(camera.yaw)
    const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch)
    const [px, py, pz] = camera.pivot
    projection.near = clamp((2.4 - camera.z) / 1.9, 0, 1)
    for (let i = 0; i < positions.length; i++) {
      const point = positions[i]
      const dx = point[0] - px, dy = point[1] - py, dz = point[2] - pz
      const rz = dx * s + dz * c
      const d = camera.z - rz * cp - dy * sp
      if (d <= 0.025) {
        depth[i] = scale[i] = x[i] = y[i] = 0
        continue
      }
      depth[i] = d
      x[i] = width / 2 + (dx * c - dz * s + camera.x) * focal / d
      y[i] = height / 2 + (dy * cp - rz * sp + camera.y) * focal / d
      scale[i] = clamp(Math.sqrt(fitDistance / d), 0.62, 3.6)
    }
    callbacks.draw(projection)
  }

  function measure() {
    if (signal.aborted) return
    const { width, height } = canvas.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    projection.width = width
    projection.height = height
    // Measure the unrotated graph so resizing preserves the current zoom.
    let ex = 0, ey = 0
    for (const [x, y, z] of positions) {
      if (z >= fitDistance) continue
      ex = Math.max(ex, Math.abs(x / (fitDistance - z)))
      ey = Math.max(ey, Math.abs(y / (fitDistance - z)))
    }
    focal = Math.max(1, Math.min(width * 0.42 / (ex || 0.36), height * 0.42 / (ey || 0.36)))
    redraw()
  }

  function redraw() {
    if (frame === null && !signal.aborted) frame = requestAnimationFrame(tick)
  }

  function advance(time: number) {
    const dt = clamp((time - lastTime) / 1000, 0, 0.05)
    lastTime = time
    const key = (k: string) => Number(down.has(k))
    const axes = [key('a') - key('d'), key('e') - key('q'), key('s') - key('w')]
    const speed = (fast ? 1.5 : 0.72) / Math.max(1, Math.hypot(...axes))
    // Integrate exponential acceleration and braking in seconds, independent of refresh rate.
    const fields = ['x', 'y', 'z'] as const
    fields.forEach((field, i) => {
      const target = axes[i] * speed
      const tau = target ? 0.072 : 0.042
      const alpha = motion?.matches ? 1 : -Math.expm1(-dt / tau)
      const delta = target * dt + (motion?.matches ? 0 : (velocity[i] - target) * tau * alpha)
      velocity[i] += (target - velocity[i]) * alpha
      if (!target && Math.abs(velocity[i]) < 0.0007) velocity[i] = 0
      camera[field] = field === 'z' ? clamp(camera.z + delta, 0.08, 7) : clamp(camera[field] + delta, -3, 3)
    })
  }

  function tick(time: number) {
    frame = null
    if (flight) {
      const { from, to, start } = flight
      const t = motion?.matches ? 1 : clamp((time - start) / 350, 0, 1)
      const f = t * t * (3 - 2 * t)
      camera.pivot = from.pivot.map((a, i) => a + (to[i] - a) * f) as Point
      camera.x = from.x * (1 - f)
      camera.y = from.y * (1 - f)
      camera.z = from.z + (0.24 - from.z) * f
      if (t === 1) flight = null
    } else if (down.size || velocity.some(Boolean)) {
      advance(time)
    }
    draw()
    if (flight || down.size || velocity.some(Boolean)) redraw()
  }

  function clearHover() {
    callbacks.hover(-1, 0, 0)
  }

  function stop() {
    down.clear()
    fast = false
    velocity.fill(0)
    flight = null
    for (const id of pointers.keys()) {
      if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id)
    }
    pointers.clear()
  }

  function reset() {
    stop()
    camera = { ...home }
    clearHover()
    redraw()
  }

  function locate(index: number) {
    const to = positions[index]
    if (!to) return
    stop()
    flight = { from: { ...camera }, to, start: performance.now() }
    clearHover()
    redraw()
  }

  function zoom(factor: number, x = projection.width / 2, y = projection.height / 2) {
    if (!Number.isFinite(factor) || factor <= 0) return
    flight = null
    const z = clamp(camera.z / factor, 0.08, 7)
    // The point under the cursor on the pivot plane stays under the cursor.
    camera.x += (x - projection.width / 2) * (z - camera.z) / focal
    camera.y += (y - projection.height / 2) * (z - camera.z) / focal
    camera.z = z
    clearHover()
    redraw()
  }

  function pixel(e: MouseEvent): Pixel {
    const rect = canvas.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }

  function press(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture?.(e.pointerId)
    flight = null
    clearHover()
    origin = pixel(e)
    dragged = pointers.size > 0
    pointers.set(e.pointerId, origin)
  }

  function move(e: PointerEvent) {
    const [x, y] = pixel(e)
    const old = pointers.get(e.pointerId)
    if (!old) {
      if (e.pointerType !== 'touch' && !pointers.size && !down.size && !flight) {
        callbacks.hover(callbacks.pick(x, y), x, y)
      }
      return
    }
    if (!dragged && Math.hypot(x - origin[0], y - origin[1]) < 4) return
    dragged = true
    const dx = x - old[0], dy = y - old[1]
    pointers.set(e.pointerId, [x, y])
    if (pointers.size === 2) {
      const [a, b] = pointers.values()
      const other = a === pointers.get(e.pointerId) ? b : a
      const before = Math.hypot(old[0] - other[0], old[1] - other[1])
      const after = Math.hypot(x - other[0], y - other[1])
      if (before > 1 && after > 1) zoom(after / before, (old[0] + other[0]) / 2, (old[1] + other[1]) / 2)
      camera.x += dx * camera.z / (2 * focal)
      camera.y += dy * camera.z / (2 * focal)
    } else if (e.shiftKey) {
      camera.x += dx * camera.z / focal
      camera.y += dy * camera.z / focal
    } else {
      camera.yaw += dx * 0.007
      camera.pitch = clamp(camera.pitch + dy * 0.007, -1.5, 1.5)
    }
    redraw()
  }

  function release(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    const [x, y] = pixel(e)
    if (!dragged && Math.hypot(x - origin[0], y - origin[1]) < 4) callbacks.select(callbacks.pick(x, y))
  }

  function keydown(e: KeyboardEvent) {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (key === 'home') {
      e.preventDefault()
      reset()
    } else if (key === 'escape') {
      stop()
      callbacks.select(-1)
      clearHover()
    } else if (moveKeys.has(key) || key === 'shift') {
      if (key !== 'shift') e.preventDefault()
      if (e.repeat) return
      flight = null
      lastTime = performance.now()
      fast = e.shiftKey
      if (moveKeys.has(key)) down.add(key)
      clearHover()
      redraw()
    }
  }

  canvas.addEventListener('pointerdown', press, { signal })
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener('pointerup', release, { signal })
  canvas.addEventListener('pointercancel', stop, { signal })
  canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener('pointerleave', clearHover, { signal })
  canvas.addEventListener('dblclick', e => {
    const index = callbacks.pick(...pixel(e))
    if (index >= 0) locate(index)
  }, { signal })
  canvas.addEventListener('wheel', e => {
    if (e.metaKey || e.ctrlKey || document.activeElement !== canvas) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? projection.height : 1
    zoom(Math.exp(-clamp(e.deltaY * unit, -120, 120) * 0.0025), ...pixel(e))
  }, { signal, passive: false })
  canvas.addEventListener('keydown', keydown, { signal })
  canvas.addEventListener('keyup', e => {
    const key = e.key.toLowerCase()
    if (!down.has(key) && key !== 'shift') return
    if (down.size) advance(performance.now())
    down.delete(key)
    fast = e.shiftKey
    if (motion?.matches && !down.size) velocity.fill(0)
    redraw()
  }, { signal })
  canvas.addEventListener('blur', stop, { signal })
  window.addEventListener('blur', stop, { signal })
  window.addEventListener('pagehide', stop, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }, { signal })
  window.addEventListener('resize', measure, { signal })
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
  observer?.observe(canvas)
  measure()

  function destroy() {
    controller.abort()
    observer?.disconnect()
    stop()
    canvas.style.touchAction = touchAction
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
  }

  return { redraw, zoom, locate, reset, destroy }
}

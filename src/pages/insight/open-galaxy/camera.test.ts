import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachCamera, type Projection } from './camera'

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup(reducedMotion = false) {
  let now = 0, next = 0
  const frames = new Map<number, FrameRequestCallback>()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++next, cb)
    return next
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }))
  vi.stubGlobal('devicePixelRatio', 3)
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn()
    disconnect = disconnect
  })
  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  document.body.append(canvas)
  const setTransform = vi.fn()
  vi.spyOn(canvas, 'getContext').mockReturnValue({ setTransform } as unknown as CanvasRenderingContext2D)
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(12, 25, 640, 500))
  const draw = vi.fn<(p: Projection) => void>(), pick = vi.fn(() => 1)
  const hover = vi.fn(), select = vi.fn()
  const camera = attachCamera(canvas, [[0, 0, 0], [0.5, 0.1, 0], [0, 0, 0.9]], { draw, pick, hover, select })
  cleanups.push(() => { camera.destroy(); canvas.remove() })

  function step(ms = 16) {
    now += ms
    const pending = Array.from(frames.values())
    frames.clear()
    pending.forEach(cb => cb(now))
    return draw.mock.calls[draw.mock.calls.length - 1][0]
  }
  function pointer(type: string, x: number, pointerId = 1) {
    canvas.dispatchEvent(new PointerEvent(type, { pointerId, clientX: x + 12, clientY: 125, pointerType: 'mouse' }))
  }
  function key(type: string, key: string, shiftKey = false) {
    canvas.dispatchEvent(new KeyboardEvent(type, { key, shiftKey }))
  }
  return { canvas, camera, frames, step, setTransform, disconnect, pointer, key, pick, hover, select, draw }
}

describe('OpenGalaxy camera', () => {
  it('projects in CSS pixels, caps pixel density, and sleeps after a single redraw', () => {
    const { step, canvas, setTransform, frames, camera, draw } = setup()
    const view = step()
    expect([canvas.width, canvas.height]).toEqual([1280, 1000])
    expect(setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(view.x[1] - view.x[0]).toBeCloseTo(640 * .42 * 1.66, 3)
    expect(view.scale[0]).toBeCloseTo(Math.sqrt(1.66))
    expect(view.near).toBeCloseTo(.38)
    expect(view.scale[2]).toBeGreaterThan(view.scale[0])
    camera.redraw()
    camera.redraw()
    step()
    expect(draw).toHaveBeenCalledTimes(2)
    expect(frames.size).toBe(0)
  })

  it('keeps page scrolling until focused, zooms toward the pointer and honors browser zoom', () => {
    const { canvas, step } = setup()
    const start = step()
    const before = start.x[1], distance = start.depth[0]
    const wheel = (ctrlKey = false) => canvas.dispatchEvent(new WheelEvent('wheel', {
      cancelable: true, clientX: before + 12, clientY: 125, deltaY: -110, ctrlKey,
    }))
    expect(wheel()).toBe(true)
    canvas.focus()
    expect(wheel(true)).toBe(true)
    expect(wheel()).toBe(false)
    const view = step()
    expect(view.x[1]).toBeCloseTo(before, 3)
    expect(view.depth[0]).toBeLessThan(distance)
  })

  it('distinguishes selection, rotation, and a pinch ending one finger at a time', () => {
    const { pointer, step, select, pick, hover, canvas } = setup()
    const distance = step().depth[0]
    pointer('pointermove', 80)
    expect(hover).toHaveBeenLastCalledWith(1, 80, 100)
    pointer('pointerdown', 80)
    pointer('pointerup', 81)
    expect(pick).toHaveBeenLastCalledWith(81, 100)
    expect(select).toHaveBeenCalledWith(1)
    pointer('pointerdown', 100)
    pointer('pointermove', 220)
    pointer('pointerup', 220)
    expect(step().depth[1]).toBeLessThan(distance)
    pointer('pointerdown', 100)
    pointer('pointerdown', 200, 2)
    pointer('pointermove', 300, 2)
    pointer('pointerup', 300, 2)
    pointer('pointerup', 100)
    expect(step().depth[0]).toBeCloseTo(distance / 2)
    expect(select).toHaveBeenCalledTimes(1)
    canvas.dispatchEvent(new PointerEvent('pointerleave'))
    expect(hover).toHaveBeenLastCalledWith(-1, 0, 0)
  })

  it('locates valid nodes, clips points behind the camera, and skips flight with reduced motion', () => {
    const { canvas, step, key, frames, pick, select } = setup(true)
    const first = step()
    const opening = [first.x[0], first.y[0], first.depth[0]]
    canvas.dispatchEvent(new MouseEvent('dblclick'))
    const view = step()
    expect([view.x[1], view.y[1], view.near, view.depth[2]]).toEqual([320, 250, 1, 0])
    expect(frames.size).toBe(0)
    pick.mockReturnValue(-1)
    canvas.dispatchEvent(new MouseEvent('dblclick'))
    expect(frames.size).toBe(0)
    key('keydown', 'Escape')
    expect(select).toHaveBeenCalledWith(-1)
    key('keydown', 'Home')
    const reset = step()
    expect([reset.x[0], reset.y[0], reset.depth[0]]).toEqual(opening)
  })

  it('animates a flight to rest and stops keyboard movement on blur', () => {
    const { step, key, frames, camera, canvas } = setup()
    step()
    camera.locate(1)
    expect(step(100).x[1]).toBeGreaterThan(320)
    expect(step(300).x[1]).toBeCloseTo(320)
    expect(frames.size).toBe(0)
    key('keydown', 'D', true)
    const x = step(40).x[1]
    expect(x).toBeLessThan(320)
    expect(step(40).x[1]).toBeLessThan(x)
    canvas.dispatchEvent(new Event('blur'))
    step()
    expect(frames.size).toBe(0)
    key('keydown', 'w')
    step(40)
    key('keyup', 'w')
    for (let i = 0; i < 12; i++) step(40)
    expect(frames.size).toBe(0)
  })

  it('removes handlers, disconnects resize observation, and cancels pending frames on destroy', () => {
    const { camera, frames, disconnect, canvas, pointer, key, select } = setup()
    camera.destroy()
    expect(disconnect).toHaveBeenCalled()
    pointer('pointerdown', 100)
    pointer('pointerup', 100)
    key('keydown', 'a')
    window.dispatchEvent(new Event('resize'))
    canvas.dispatchEvent(new MouseEvent('dblclick'))
    camera.redraw()
    expect(frames.size).toBe(0)
    expect(select).not.toHaveBeenCalled()
  })
})

import { act, fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'
import zh from '@/i18n/locales/zh.json'
import OpenGalaxyPage from './index'
import type { GalaxyGraph, GalaxyNode } from './types'

const graph: GalaxyGraph = {
  version: 'v1', buckets: 1, months: Array(12).fill('2026-01'), labels: {}, overview: [],
  nodes: Array.from({ length: 7 }, (_, i): GalaxyNode => ({
    id: ':projects/p' + i, name: 'Project ' + i, nameZh: '', kind: 'project', score: 100 - i,
    position: [0, 0, 0], links: [], nearby: [], domains: [], initiators: [], foundations: [], overlap: false,
  })),
}
const fetchDetail = vi.fn(async () => ({ openrank: [], activity: [] }))
const update = vi.fn()
vi.mock('./api', () => ({ loadGalaxy: async () => graph, detailLoader: () => fetchDetail }))
vi.mock('./renderer', () => ({ createRenderer: () => ({ update, destroy: vi.fn() }) }))

afterEach(() => {
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

async function setup(search = '') {
  let height = 140
  let measure: () => void
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, 300, height))
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { measure = callback }
    observe() {}
    disconnect() {}
  })
  window.history.replaceState(null, '', '/insight/open-galaxy' + search)
  const i18n = createInstance()
  await i18n.init({ lng: 'zh', resources: { zh: { translation: zh } } })
  render(<I18nextProvider i18n={i18n}><OpenGalaxyPage /></I18nextProvider>)
  await screen.findByRole('complementary', { name: '星图快览' })
  return (newHeight: number) => act(() => { height = newHeight; measure() })
}

it.each(['', '?node=missing'])('shows the ranking and logos without selecting or fetching a project for "%s"', async search => {
  await setup(search)
  expect(screen.getByRole('heading', { name: '项目影响力' })).toBeVisible()
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ focus: -1 }))
  expect(fetchDetail).not.toHaveBeenCalled()
  const logo = screen.getByAltText('Project 0')
  expect(logo.getAttribute('src')).toMatch(/\/logos\/projects\/p0\.png$/)
  fireEvent.error(logo)
  expect(screen.getByText('P')).toBeVisible()
  fireEvent.click(screen.getByText('Project 0'))
  expect(fetchDetail).toHaveBeenCalledWith(0, expect.any(AbortSignal))
  expect(new URLSearchParams(location.search).get('node')).toBe(':projects/p0')
})

it('honors a link to the first node and clears the selection on close', async () => {
  await setup('?node=%3Aprojects%2Fp0')
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ focus: 0 }))
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  expect(screen.getByRole('heading', { name: '项目影响力' })).toBeVisible()
  expect(location.search).toBe('')
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ focus: -1 }))
})

it('fits complete rows and keeps the last page reachable when the panel resizes', async () => {
  const resize = await setup()
  const next = screen.getByRole('button', { name: '下一页' })
  expect(screen.getAllByAltText(/^Project /)).toHaveLength(3)
  fireEvent.click(next)
  fireEvent.click(next)
  expect(screen.getByText('7')).toBeVisible()
  expect(next).toBeDisabled()
  resize(220)
  expect(screen.getByText('2 / 2')).toBeVisible()
  expect(screen.getAllByAltText(/^Project /)).toHaveLength(2)
  resize(0)
  expect(screen.getByText('2 / 2')).toBeVisible()
  resize(87)
  expect(screen.getByText('7 / 7')).toBeVisible()
  expect(screen.getByText('Project 6')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '上一页' }))
  expect(screen.getByText('Project 5')).toBeVisible()
})

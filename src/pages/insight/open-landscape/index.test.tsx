import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import en from '@/i18n/locales/en.json';
import zh from '@/i18n/locales/zh.json';
import OpenLandscapePage from './index';

const company = { id: ':companies/openai', name: 'OpenAI', type: 'Company' };
const institution = { id: ':institutions/lab', name: 'Lab', type: 'Institution-0' };
const community = { id: ':communities/team', name: 'Team', type: 'Community' };
const foundation = { id: ':foundations/example', name: 'Example Foundation', type: 'Foundation' };
const codex = { id: ':companies/openai/codex', name: 'Codex', type: 'Project', initiators: [company] };
const domains: Record<string, unknown> = {
  agentic_ai: {
    id: ':technology/agentic_ai', label_type: 'Tech-0', name: 'Agentic AI',
    children: [{
      id: ':technology/agentic_ai/agent_infra', name: 'Agent Infra', type: 'Tech-1',
      children: [
        { id: ':projects/demo', name: 'Demo', type: 'Project', initiators: [company, institution, community, foundation] },
        { id: ':technology/agentic_ai/agent_infra/agentic_coding', name: 'Agentic coding', type: 'Tech-2', children: [codex] },
      ],
    }],
  },
  cryptography: {
    id: ':technology/cryptography', label_type: 'Tech-0', name: 'Cryptography', name_zh: '密码学',
    children: [
      { id: ':projects/botan', type: 'Project', name: 'Botan', meta: { version: '1', cryptography: { algorithms: ['sha-256'] } } },
      { id: ':projects/test', type: 'Project', name: 'Other', meta: { cryptography: { algorithms: [] } } },
    ],
  },
  database: {
    id: ':technology/database', label_type: 'Tech-0', name: 'Database', name_zh: '数据库',
    children: [{
      id: ':technology/database/graph', name: 'Graph', name_zh: '图数据库', type: 'Tech-1',
      children: [{ id: ':projects/graph', name: 'GraphDB', type: 'Project', initiators: [company, institution, community] }],
    }],
  },
  cloud_native: {
    id: ':technology/cloud_native', label_type: 'Tech-0', name: 'Cloud Native', name_zh: '云原生',
    children: [
      { id: ':projects/cloud', name: 'Cloud', type: 'Project', initiators: [company, institution] },
      {
        id: ':technology/cloud_native/serverless', name: 'Cloud Native - Serverless', name_zh: '无服务器', type: 'Tech-1',
        children: [{
          id: ':technology/cloud_native/serverless/framework', type: 'Tech-2',
          name: 'Cloud Native - Serverless - Framework - SDK', name_zh: '',
          children: [{ id: ':projects/sdk', name: 'SDK', type: 'Project' }],
        }],
      },
    ],
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function setup(firstResponse?: Response, lng = 'zh') {
  // Radix hides detached previews. Give jsdom a visible viewport and tile.
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1280);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(720);
  vi.spyOn(HTMLAnchorElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 160, 92, 86));
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const fetchMeta = vi.fn(async (url: string, _options?: RequestInit) => {
    const key = new URL(url).pathname.split('/')[2];
    return Response.json(domains[key]);
  });
  if (firstResponse) fetchMeta.mockResolvedValueOnce(firstResponse);
  vi.stubGlobal('fetch', fetchMeta);
  const i18n = createInstance();
  await i18n.init({ lng, resources: { zh: { translation: zh }, en: { translation: en } } });
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/insight/open-landscape']}>
        <Routes>
          <Route path="/insight/open-landscape" element={<OpenLandscapePage />} />
          <Route path="/insight/companies/openai/codex" element={<h1>Codex 详情</h1>} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
  const viewport = screen.getByRole('tabpanel').parentElement!;
  vi.spyOn(viewport, 'clientWidth', 'get').mockReturnValue(1280);
  vi.spyOn(viewport, 'clientHeight', 'get').mockReturnValue(600);
  return fetchMeta;
}

it.each([
  ['zh', '项目卡片大小说明', '如果项目最新一个月的 OpenRank 超过 500，卡片会放大到 2×2。'],
  ['en', 'How project cards are sized', 'Projects use larger 2×2 cards when their latest monthly OpenRank exceeds 500.'],
])('explains the large card threshold on hover in %s', async (language, name, explanation) => {
  const user = userEvent.setup();
  await setup(undefined, language);
  await screen.findByText('Codex');
  const help = within(screen.getByRole('banner')).getByRole('button', { name });
  expect(screen.queryByText(explanation)).not.toBeInTheDocument();
  await user.hover(help);
  expect(await screen.findByRole('tooltip')).toHaveTextContent(explanation);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('lets touch users toggle the card size explanation', async () => {
  const user = userEvent.setup();
  await setup();
  const help = screen.getByRole('button', { name: '项目卡片大小说明' });
  await user.pointer({ keys: '[TouchA]', target: help });
  expect(await screen.findByRole('tooltip')).toHaveTextContent('超过 500');
  await user.pointer({ keys: '[TouchA]', target: help });
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('keeps nested and direct projects and opens the Insight project route', async () => {
  await setup();
  const link = await screen.findByRole('link', { name: /Codex.*OpenAI/ });
  expect(screen.getByRole('tab', { name: 'Agentic AI' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByText('直属项目')).toBeVisible();
  expect(screen.getByRole('link', { name: /Demo.*Example Foundation/ })).toBeVisible();
  expect(link).toHaveAttribute('href', '/insight/companies/openai/codex');
  fireEvent.click(link);
  expect(await screen.findByRole('heading', { name: 'Codex 详情' })).toBeVisible();
});

it('loads a localized preview only on hover and reuses its monthly OpenRank history', async () => {
  const user = userEvent.setup();
  const requests = await setup();
  const tile = await screen.findByRole('link', { name: /Codex.*OpenAI/ });
  expect(requests).toHaveBeenCalledTimes(1);
  requests.mockResolvedValueOnce(Response.json({
    id: codex.id, label_type: 'Project', name: 'Codex', description: 'Coding agent', description_zh: '编码智能体',
  })).mockResolvedValueOnce(Response.json({
    '2026-11': 83.45, '2026Q4': 123, '2026': 450, '2026-10': 40,
  }));
  await user.hover(within(tile).getByAltText('Codex'));
  const card = within(await screen.findByRole('region', { name: 'Codex' }));
  expect(await card.findByText('编码智能体')).toBeVisible();
  expect(card.getByText(/发起方/).parentElement).toHaveTextContent('发起方 · OpenAI');
  const details = card.getByRole('link', { name: '在新标签页打开 Codex 的项目详情' });
  await user.hover(details);
  expect(details).toBeVisible();
  expect(details).toHaveAttribute('href', tile.getAttribute('href'));
  expect(details).toHaveAttribute('target', '_blank');
  expect(details).toHaveAttribute('rel', 'noopener noreferrer');
  expect(requests.mock.calls.slice(1).map(([url]) => url)).toEqual([
    'https://oss.open-digger.cn/companies/openai/codex/meta.json',
    'https://oss.open-digger.cn/companies/openai/codex/openrank.json',
  ]);
  const chart = await card.findByRole('img', { name: /OpenRank.*2026-11 83.45/ });
  fireEvent.keyDown(chart, { key: 'ArrowLeft' });
  expect(chart).toHaveAccessibleName(/2026-10 40$/);
  await user.unhover(details);
  await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
  await user.hover(tile);
  expect(await screen.findByText('编码智能体')).toBeVisible();
  expect(requests).toHaveBeenCalledTimes(3);
});

it('lets wheel events over the preview reach the landscape scroll container', async () => {
  const requests = await setup();
  const tile = await screen.findByRole('link', { name: /Codex.*OpenAI/ });
  const viewport = tile.closest('.landscape-scroll')!;
  const onWheel = vi.fn();
  viewport.addEventListener('wheel', onWheel);
  requests.mockResolvedValueOnce(Response.json({ ...codex, label_type: 'Project', description: 'Coding agent' }))
    .mockResolvedValueOnce(Response.json({ '2026-10': 40, '2026-11': 83.45 }));
  await userEvent.hover(tile);
  const preview = within(await screen.findByRole('region', { name: 'Codex' }));
  const chart = await preview.findByRole('img', { name: /OpenRank/ });
  expect(fireEvent.wheel(chart, { deltaY: 80, cancelable: true })).toBe(true);
  expect(fireEvent.wheel(preview.getByText('Coding agent'), { deltaY: -80, cancelable: true })).toBe(true);
  expect(onWheel).toHaveBeenCalledTimes(2);
});

it('retains the full name, initiator and exported score if preview files are absent', async () => {
  const user = userEvent.setup();
  const name = 'Adversarial Robustness Toolkit';
  const sponsor = 'LF AI & Data Foundation';
  const requests = await setup(Response.json({
    id: ':technology/agentic_ai', label_type: 'Tech-0', name: 'Agentic AI',
    children: [{ ...codex, name, initiators: [company, { ...foundation, name: sponsor }],
      openrank: { month: '2026-11', value: 83.45 } }],
  }));
  const tile = await screen.findByRole('link', { name: `${name} · ${sponsor}` });
  requests.mockResolvedValueOnce(new Response(null, { status: 404 })).mockRejectedValueOnce(new Error('offline'));
  await user.hover(tile);
  const card = await screen.findByRole('region', { name });
  expect(await within(card).findByText('暂无项目介绍')).toBeVisible();
  expect(card).toHaveTextContent(name);
  expect(card).toHaveTextContent(sponsor);
  expect(card).toHaveTextContent('OpenRank · 2026-11 · 83.45');
  expect(card).toHaveTextContent('暂无 OpenRank 历史数据');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('region')).not.toBeInTheDocument();
});

it('uses the available description and parent labels when only one month is published', async () => {
  const requests = await setup(Response.json({
    id: ':technology/agentic_ai', label_type: 'Tech-0', name: 'Agentic AI',
    children: [{ ...codex, initiators: [], owner: 'openai' }],
  }));
  const tile = await screen.findByRole('link', { name: /Codex.*openai/ });
  requests.mockResolvedValueOnce(Response.json({
    id: codex.id, name: codex.name, label_type: 'Project', description: 'Coding agent', description_zh: '',
    labels: [company, foundation],
  })).mockResolvedValueOnce(Response.json({ '2026-10': 2.5, '2026': 10 }));
  fireEvent.focus(tile);
  const card = await screen.findByRole('region', { name: 'Codex' });
  expect(await within(card).findByText('Coding agent')).toBeVisible();
  expect(card).toHaveTextContent('发起方 · Example Foundation');
  expect(within(card).getByRole('img', { name: /OpenRank.*2026-10 2.5/ })).toBeVisible();
});

it('cancels unfinished preview requests and displays the next project independently', async () => {
  const user = userEvent.setup();
  const requests = await setup(undefined, 'en');
  const first = await screen.findByRole('link', { name: /Codex.*OpenAI/ });
  requests.mockImplementationOnce(() => new Promise(() => {}))
    .mockImplementationOnce(() => new Promise(() => {}));
  await user.hover(first);
  await screen.findByRole('region', { name: 'Codex' });
  const firstSignal = requests.mock.calls[1][1]?.signal;
  expect(firstSignal?.aborted).toBe(false);
  requests.mockResolvedValueOnce(Response.json({
    id: ':projects/demo', name: 'Demo', label_type: 'Project', description: 'Sample application',
  })).mockResolvedValueOnce(new Response(null, { status: 404 }));
  await user.hover(screen.getByRole('link', { name: /Demo.*Example Foundation/ }));
  const card = await screen.findByRole('region', { name: 'Demo' });
  expect(await within(card).findByText('Sample application')).toBeVisible();
  expect(within(card).getByRole('link', { name: 'Open Demo project details in a new tab' }))
    .toHaveAttribute('href', '/insight/projects/demo');
  expect(card).toHaveTextContent('Initiator · Example Foundation');
  expect(card).toHaveTextContent('OpenRank history is unavailable.');
  expect(firstSignal?.aborted).toBe(true);
  expect(screen.queryByRole('region', { name: 'Codex' })).not.toBeInTheDocument();
});

it('uses the same heading levels and exported names for Agentic AI and Cloud Native', async () => {
  const user = userEvent.setup();
  await setup();
  await screen.findByText('Codex');
  expect(screen.getAllByRole('heading').map(node => node.tagName)).toEqual(['H1', 'H2', 'H3']);
  expect(screen.getByRole('heading', { level: 2, name: 'Agent Infra' })).toBeVisible();
  expect(screen.getByRole('heading', { level: 3, name: /Agentic coding/ })).toBeVisible();
  expect(screen.getByRole('option', { name: 'Agent Infra' })).toBeVisible();
  await user.click(screen.getByRole('tab', { name: '云原生' }));
  await screen.findByText('SDK');
  expect(screen.getAllByRole('heading').map(node => node.tagName)).toEqual(['H1', 'H2', 'H3']);
  expect(screen.getByRole('heading', { level: 2, name: '无服务器' })).toBeVisible();
  expect(screen.getByRole('heading', { level: 3, name: /Framework - SDK/ })).toBeVisible();
  await user.selectOptions(screen.getByRole('combobox'), '无服务器');
  expect(screen.getByText('SDK')).toBeVisible();
  expect(screen.queryByText('Cloud')).not.toBeInTheDocument();
});

it.each([
  ['zh', '智能体概览', '智能体基础设施', '基础设施说明', '智能体编程', '编程说明'],
  ['en', 'Agent overview', 'Agent Infra', 'Infrastructure overview', 'Agentic coding', 'Coding overview'],
])('shows exported %s category descriptions in the tabs, filters and headings', async (lng, overview, parent, definition, child, detail) => {
  const user = userEvent.setup();
  await setup(Response.json({
    id: ':technology/agentic_ai', label_type: 'Tech-0', name: 'Agentic AI',
    description: 'Agent overview', description_zh: '智能体概览',
    children: [{
      id: ':technology/agentic_ai/agent_infra', type: 'Tech-1', name: 'Agent Infra', name_zh: '智能体基础设施',
      description: 'Infrastructure overview', description_zh: '基础设施说明',
      children: [{
        id: ':technology/agentic_ai/agent_infra/agentic_coding', type: 'Tech-2', name: 'Agentic coding',
        name_zh: '智能体编程', description: 'Coding overview', description_zh: '编程说明', children: [codex],
      }],
    }],
  }), lng);
  expect(await screen.findByRole('option', { name: parent })).toHaveAttribute('title', definition);
  expect(screen.getByRole('tab', { name: 'Agentic AI' })).toHaveAttribute('title', overview);
  expect(screen.getByRole('heading', { name: parent, level: 2 })).toBeVisible();
  await user.hover(screen.getByText(child));
  const tooltip = await screen.findByRole('tooltip');
  expect(tooltip).toHaveTextContent(child);
  expect(tooltip).toHaveTextContent(detail);
});

it('shows a long category name in full even when the exported description is missing', async () => {
  const user = userEvent.setup();
  await setup();
  await screen.findByText('Codex');
  await user.click(screen.getByRole('tab', { name: '云原生' }));
  const name = await screen.findByText('Framework - SDK');
  await user.hover(name);
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Framework - SDK');
});

it('loads domains on demand and switches the partner and source links with the selected tab', async () => {
  const user = userEvent.setup();
  const fetchMeta = await setup();
  function expectLinks(domain: string, name: string, href: string) {
    const links = screen.getAllByRole('link', { name: /^(Agentic AI Landscape|DB-Engines|CNCF Landscape|Crypto-cbom)$/ });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName(name);
    expect(links[0]).toHaveAttribute('href', href);
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: /^OpenDigger/ })).toHaveAttribute(
      'href', `https://github.com/X-lab2017/open-digger/tree/master/labeled_data/technology/${domain}`,
    );
  }
  await screen.findByText('Codex');
  expect(fetchMeta).toHaveBeenCalledTimes(1);
  expectLinks('agentic_ai', 'Agentic AI Landscape', 'https://insights.inclusion-ai.org/');
  await user.click(screen.getByRole('tab', { name: '数据库' }));
  expect(await screen.findByRole('link', { name: /GraphDB.*Team/ })).toBeVisible();
  expect(screen.getByRole('heading', { level: 2, name: /图数据库/ })).toBeVisible();
  expect(screen.queryByText('Codex')).not.toBeInTheDocument();
  expectLinks('database', 'DB-Engines', 'https://db-engines.com/');
  await user.click(screen.getByRole('tab', { name: '云原生' }));
  expect(await screen.findByRole('link', { name: /Cloud.*Lab/ })).toBeVisible();
  expectLinks('cloud_native', 'CNCF Landscape', 'https://landscape.cncf.io/');
  await user.click(screen.getByRole('tab', { name: '密码学' }));
  expect(await screen.findByText('Botan')).toBeVisible();
  expectLinks('cryptography', 'Crypto-cbom', 'https://github.com/TheLabLens/crypto-cbom');
  expect(screen.getByRole('link', { name: /^OpenDigger/ })).toHaveTextContent('TheLabLens / Crypto-cbom · CC BY-SA 4.0');
  expect(fetchMeta.mock.calls.map(([url]) => String(url).split('?')[0])).toEqual(
    ['agentic_ai', 'database', 'cloud_native', 'cryptography'].map(key => `https://oss.open-digger.cn/technology/${key}/meta.json`),
  );
  await user.click(screen.getByRole('tab', { name: 'Agentic AI' }));
  expect(screen.getByText('Codex')).toBeVisible();
  expectLinks('agentic_ai', 'Agentic AI Landscape', 'https://insights.inclusion-ai.org/');
  expect(fetchMeta).toHaveBeenCalledTimes(4);
});

it('filters by initiator and clears the search without loading metadata again', async () => {
  const fetchMeta = await setup();
  await screen.findByText('Codex');
  const input = screen.getByLabelText('搜索项目或发起方');
  fireEvent.change(input, { target: { value: 'openai' } });
  expect(screen.getByText('Codex')).toBeVisible();
  expect(screen.queryByText('Demo')).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'missing' } });
  expect(screen.getByText('没有匹配的项目')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '清空搜索' }));
  expect(screen.getByText('Demo')).toBeVisible();
  expect(fetchMeta).toHaveBeenCalledTimes(1);
});

it.each([
  ['HTTP failure', new Response(null, { status: 503 })],
  ['legacy metadata without children', Response.json({ id: ':technology/agentic_ai', label_type: 'Tech-0', labels: [] })],
  ['wrong domain', Response.json(domains.database)],
] as const)('retries OpenDigger after %s', async (_, firstResponse) => {
  const fetchMeta = await setup(firstResponse);
  expect(await screen.findByRole('alert')).toHaveTextContent('暂时无法获取该领域的分类数据');
  fireEvent.click(await screen.findByRole('button', { name: '重试' }));
  expect(await screen.findByText('Codex')).toBeVisible();
  expect(fetchMeta).toHaveBeenCalledTimes(2);
});

it('keeps the domain usable when a project has an unfamiliar metadata format', async () => {
  await setup(Response.json({
    id: ':technology/agentic_ai', label_type: 'Tech-0', name: 'Agentic AI',
    children: [
      { ...codex, meta: { cryptography: { algorithms: [{ id: 'sha-256' }] } } },
      { id: ':projects/demo', type: 'Project', name: 'Demo', meta: { tags: ['example'] } },
    ],
  }));
  expect(await screen.findByText('Codex')).toBeVisible();
  expect(screen.getByText('Demo')).toBeVisible();
  fireEvent.change(screen.getByLabelText('搜索项目或发起方'), { target: { value: 'demo' } });
  expect(screen.getByText('Demo')).toBeVisible();
  expect(screen.queryByText('Codex')).not.toBeInTheDocument();
});

it('searches the cryptography domain by algorithm with or without punctuation', async () => {
  const user = userEvent.setup();
  await setup();
  await user.click(screen.getByRole('tab', { name: '密码学' }));
  await screen.findByText('Botan');
  const input = screen.getByLabelText('搜索项目、发起方或算法');
  for (const value of ['SHA256', 'SHA-256', 'sha 256']) {
    fireEvent.change(input, { target: { value } });
    expect(screen.getByText('Botan')).toBeInTheDocument();
    expect(screen.queryByText('Other')).not.toBeInTheDocument();
  }
});

it.each([
  ['Botan', 'sha-256'],
  ['Other', '算法证据待核实'],
])('shows the exported algorithm evidence for %s without requiring a history file', async (name, text) => {
  const user = userEvent.setup();
  const requests = await setup();
  await user.click(screen.getByRole('tab', { name: '密码学' }));
  const tile = await screen.findByRole('link', { name });
  requests.mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  await user.hover(tile);
  const preview = await screen.findByRole('region', { name });
  expect(await within(preview).findByText('暂无 OpenRank 历史数据')).toBeVisible();
  expect(preview).toHaveTextContent(text);
});

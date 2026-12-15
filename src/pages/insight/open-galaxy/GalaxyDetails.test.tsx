import { fireEvent, render, screen, within } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import zh from '@/i18n/locales/zh.json';
import en from '@/i18n/locales/en.json';
import { CommunityDeveloperOpenRank } from '../components/CommunityDeveloperOpenRank';
import { GalaxyDetails } from './GalaxyDetails';
import type { GalaxyDetail, GalaxyGraph, GalaxyNode } from './types';

const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`);
const links = Array.from({ length: 6 }, (_, i) => ({ project: 0, developer: i + 2, rank: i + 1, score: 132.946 - i }));
const shared = { project: 1, developer: 2, rank: 4, score: 38.91 };
const position: [number, number, number] = [0, 0, 0];
const graph: GalaxyGraph = {
  version: 'v1', buckets: 1, months, overview: [],
  labels: { ':tech/db': { name: 'Database', nameZh: '数据库' } },
  nodes: [
    {
      kind: 'project', id: ':companies/lab/alpha', name: 'Alpha', nameZh: '阿尔法', position, score: 4242,
      links: [...links].reverse(), nearby: [1], domains: [':tech/db'], initiators: [], foundations: [], overlap: false,
    },
    {
      kind: 'project', id: ':projects/beta', name: 'Beta', nameZh: '', position, score: 8,
      links: [shared], nearby: [], domains: [], initiators: [], foundations: [], overlap: true,
    },
    ...links.map((link, i): GalaxyNode => ({
      kind: 'developer', id: `AtomGit:${i + 1}`, platform: 'AtomGit', actorId: String(i + 1),
      name: `actor-${i + 1}`, score: null, position, links: i === 0 ? [shared, link] : [link],
    })),
  ],
};
const detail: GalaxyDetail = {
  openrank: [1, 2, 3, 4, 5, 6, 7, 8, 9, null, 0, null],
  activity: months.map(() => 2), participants: months.map(() => 3), items: months.map(() => 4),
  contributions: { ':companies/lab/alpha': months.map(() => 7), ':projects/beta': months.map(() => 8) },
};

function setup(language = 'zh') {
  const i18n = createInstance();
  void i18n.init({ lng: language, resources: { zh: { translation: zh }, en: { translation: en } } });
  const actions = { onSelect: vi.fn(), onRetry: vi.fn(), onClose: vi.fn(), onLocate: vi.fn() };
  const view = (index: number, data?: GalaxyDetail, error = false) => (
    <I18nextProvider i18n={i18n}>
      <GalaxyDetails graph={graph} index={index} sourceProject={0} detail={data} error={error} {...actions} />
    </I18nextProvider>
  );
  return { i18n, view, ...actions };
}

describe('GalaxyDetails', () => {
  it('uses the snapshot ranks, a single contribution column and five entries per page', () => {
    const { view, onSelect, onLocate, onClose } = setup();
    const { container, rerender } = render(view(0, detail));
    const dashboard = screen.getByRole('link', { name: '打开完整看板' });
    expect(dashboard).toHaveAttribute('href', '/insight/companies/lab/alpha');
    expect(dashboard).toHaveAttribute('target', '_blank');
    expect(dashboard).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('数据库')).toBeVisible();
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['排名', '名称', 'OpenRank 贡献度']);
    expect(screen.getAllByRole('row')).toHaveLength(6);
    expect(within(screen.getAllByRole('row')[1]).getByText('132.9')).toBeVisible();
    expect(screen.queryByText('actor-6')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'actor-1' }));
    expect(onSelect).toHaveBeenCalledWith(2);
    fireEvent.click(container.querySelector('#nextPageBtn')!);
    expect(screen.getByText('actor-6')).toBeVisible();
    rerender(view(1, detail));
    expect(screen.getByText('38.9')).toBeVisible();
    expect(screen.getByText('标签范围重叠')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '定位' }));
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    expect(onLocate).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('preserves missing months, keeps real zeros and shows monthly sums separately', () => {
    const { view } = setup();
    const { container } = render(view(0, detail));
    expect(screen.getByRole('button', { name: /累计影响力/ })).toHaveTextContent('4,242');
    expect(screen.getByRole('button', { name: /开发者人次/ })).toHaveTextContent('36');
    expect(screen.getByRole('button', { name: /活跃 Issue/ })).toHaveTextContent('48');
    const path = container.querySelector('.detail-trend-chart__line')!.getAttribute('d');
    expect(path?.match(/M/g)).toHaveLength(2);
    expect(screen.getByText(/10\/12/)).toBeVisible();
    const chart = screen.getByRole('img', { name: /影响力.*2026-12.*暂无数据/ });
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(within(screen.getByRole('tooltip')).getByText('0')).toBeVisible();
    expect(chart).toHaveAccessibleName(/2026-11 0$/);
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(within(screen.getByRole('tooltip')).getByText('—')).toBeVisible();
    expect(chart).toHaveAccessibleName(/2026-10 暂无数据$/);
    fireEvent.click(screen.getByRole('button', { name: /累计活跃度/ }));
    expect(screen.getByRole('img', { name: /活跃度.*2026-12 2/ })).toBeVisible();
  });

  it('preserves the developer platform, chooses the source project, and supports both project actions', () => {
    const { view, onSelect } = setup('en');
    render(view(2, detail));
    const dashboard = screen.getByRole('link', { name: 'Open full dashboard' });
    expect(dashboard).toHaveAttribute('href', '/insight/atomgit/actor-1');
    expect(dashboard).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('img', { name: /Alpha.*2026-12 7/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Show contributions to Beta' }));
    expect(screen.getByRole('img', { name: /Beta.*2026-12 8/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Open project Beta' }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('keeps links and scores available while loading, retrying and missing a metric', () => {
    const { view, onRetry } = setup();
    const { rerender } = render(view(0));
    expect(screen.getByRole('status')).toBeVisible();
    rerender(view(0, undefined, true));
    expect(screen.getByText('132.9')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledOnce();
    rerender(view(0, { ...detail, openrank: months.map(() => null) }));
    expect(screen.getByText('暂无数据')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the full dashboard columns, deltas and developer callback', () => {
    const { i18n } = setup();
    const onOpen = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <CommunityDeveloperOpenRank
          details={{ '2026-11': [['GitHub', 7, 'dev', 1]], '2026-12': [['GitHub', 7, 'dev', 3.2]] }}
          activityDetails={null} meta={null} timeType="month" sectionTimeValue="2026-12" lang="zh"
          t={(key) => i18n.t(key)} onDeveloperClick={onOpen} onSectionTimeChange={vi.fn()}
        />
      </I18nextProvider>
    );
    expect(screen.getAllByRole('columnheader')).toHaveLength(10);
    expect(screen.getByText('2.2')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '用户数据看板' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: '7', platform: 'GitHub', login: 'dev' }));
  });
});

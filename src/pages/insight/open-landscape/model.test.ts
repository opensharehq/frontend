import { expect, it } from 'vitest';
import { domains } from './api';
import { buildLandscape, groupSpans, projectColumns, projectLogoSize, projectSpan, readCategory, selectInitiator } from './model';

it('keeps the closest foundation and treats research groups and universities as institutions', () => {
  const company = { id: ':companies/org', type: 'Company', name: 'Org' };
  const lab = { id: ':institutions/lab', type: 'Institution-1', name: 'Lab' };
  const university = { id: ':universities/u', type: 'University-0', name: 'University' };
  const umbrella = { id: ':foundations/f', type: 'Foundation', name: 'F' };
  const affiliate = { ...umbrella, id: ':foundations/f/child', name: 'Child' };
  expect(selectInitiator([company, lab, university])).toBe(lab);
  expect(selectInitiator([company, university])).toBe(university);
  expect(selectInitiator([lab, affiliate, umbrella])).toBe(affiliate);
});

it('preserves all memberships while counting each project once and ignoring empty categories', () => {
  const shared = { id: ':projects/shared', name: 'Shared', type: 'Project', owner: 'team' };
  const domain = readCategory({
    ...domains[1],
    children: [
      { id: ':technology/database/graph', name: 'Database - Graph', type: 'Tech-1', children: [shared] },
      { id: ':technology/database/vector', name: 'Vector', type: 'Tech-1', children: [shared] },
      { id: ':technology/database/empty', name: 'Empty', type: 'Tech-1' },
      { id: ':projects/direct', name: 'Direct', type: 'Project' },
    ],
  });
  const all = buildLandscape(domain, '', '');
  expect(all.count).toBe(2);
  expect(all.sections[0].groups.map(group => group.category.name)).toEqual(['Graph', 'Vector', 'Database']);
  expect(buildLandscape(domain, 'graph', '').count).toBe(1);
  expect(buildLandscape(domain, '', 'TEAM').count).toBe(1);
});

it('orders each category by OpenRank and keeps the original logo scale when filtering', () => {
  const foundation = { id: ':foundations/example', type: 'Foundation', name: 'Example' };
  const project = (name: string, value?: number) => ({
    id: ':projects/' + name, type: 'Project', name,
    openrank: value === undefined ? undefined : { month: '2026-11', value },
  });
  const domain = readCategory({
    ...domains[0],
    children: [{
      id: ':technology/agentic_ai/infra', type: 'Tech-1', name: 'Infra',
      children: [
        project('Absent'), { ...project('Beta', 10), initiators: [foundation] },
        project('Zero', 0), project('Top', 1000), project('Alpha', 10),
      ],
    }, project('Direct', 1)],
  });
  const group = domain.children[0];
  expect(group.projects.map(item => item.name)).toEqual(['Top', 'Alpha', 'Beta', 'Zero', 'Absent']);
  const sizes = group.projects.map(item => projectLogoSize(item, group));
  expect(sizes[0]).toBe(40);
  expect(sizes[1]).toBeLessThan(40);
  expect(sizes[1]).toBeGreaterThan(24);
  expect(sizes[2]).toBe(sizes[1]);
  expect(sizes[4]).toBe(24);
  expect(projectLogoSize(domain.projects[0], domain)).toBe(40);
  const filtered = buildLandscape(domain, '', 'Beta').sections[0].groups[0];
  expect(projectLogoSize(filtered.items[0], filtered.category)).toBe(sizes[2]);
});

it('counts four cells only for projects strictly above 500 and keeps project counts unchanged', () => {
  const domain = readCategory({
    ...domains[1],
    children: [undefined, 499.99, 500, 500.01, 1200].map((value, i) => ({
      id: ':projects/p' + i, name: 'Project ' + i, type: 'Project',
      openrank: value === undefined ? undefined : { month: '2026-11', value },
    })),
  });
  const { sections, count } = buildLandscape(domain, '', '');
  const group = sections[0].groups[0];
  expect(group.items.map(projectSpan)).toEqual([2, 2, 1, 1, 1]);
  expect(group.cells).toBe(11);
  expect(count).toBe(5);
  expect(projectColumns(group.items, 2)).toBe(2);
  expect(projectColumns(group.items, 3)).toBe(4);
  expect(projectColumns(group.items, 5)).toBe(5);
  const filtered = buildLandscape(domain, '', 'Project 3');
  expect(filtered.count).toBe(1);
  expect(filtered.sections[0].groups[0].cells).toBe(4);
  expect(projectColumns(filtered.sections[0].groups[0].items, 3)).toBe(3);
});

it('fits wide groups and smaller adjacent categories to whole rows on desktop and mobile', () => {
  expect(groupSpans([75, 12, 6], 9)).toEqual([9, 6, 3]);
  expect(groupSpans([75, 12, 6], 3)).toEqual([3, 3, 3]);
});

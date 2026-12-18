import type { Child, Label } from './api';

export interface Category extends Omit<Label, 'type'> {
  projects: ProjectItem[];
  children: Category[];
}

export interface ProjectItem extends Label {
  initiator?: Label;
  owner?: string;
  openrank?: Child['openrank'];
}

const priority: Record<string, number> = {
  Foundation: 0, Community: 1, Institution: 2, University: 2, Agency: 2, Company: 3,
};

export function selectInitiator(candidates: Label[]) {
  // The export lists the nearest parent first. Keep that order within a tier.
  let best: Label | undefined;
  let rank = Infinity;
  for (const candidate of candidates) {
    const current = priority[candidate.type.split('-')[0]];
    if (current < rank) {
      best = candidate;
      rank = current;
    }
  }
  return best;
}

export function slug(label: { id: string }) {
  return label.id.slice(label.id.lastIndexOf('/') + 1);
}

export function displayName(label: { name: string; name_zh?: string }, zh: boolean) {
  return (zh && label.name_zh) || label.name;
}

type CategoryLabel = Omit<Label, 'type'> & { children?: Child[] };

// Some exports include the parent path in each name. Keep any other separators in the label.
function localName(name: string, parent?: string) {
  return parent && name.startsWith(parent + ' - ') ? name.slice(parent.length + 3) : name;
}

export function readCategory(label: CategoryLabel, parent?: CategoryLabel): Category {
  const projects: ProjectItem[] = [];
  const children: Category[] = [];
  for (const node of label.children ?? []) {
    if (node.type === 'Project') {
      projects.push({ ...node, initiator: selectInitiator(node.initiators ?? []) });
    } else if (node.type.startsWith('Tech-')) {
      const nested = readCategory(node, label);
      if (nested.projects.length || nested.children.length) children.push(nested);
    }
  }
  return {
    id: label.id,
    name: localName(label.name, parent?.name),
    name_zh: label.name_zh && localName(label.name_zh, parent?.name_zh),
    description: label.description,
    description_zh: label.description_zh,
    projects: projects.sort(compareProjects),
    children,
  };
}

function compareProjects(a: ProjectItem, b: ProjectItem) {
  return (b.openrank?.value ?? -1) - (a.openrank?.value ?? -1)
    || a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id);
}

export const LARGE_CARD_THRESHOLD = 500;

export function projectSpan(project: ProjectItem) {
  return (project.openrank?.value ?? 0) > LARGE_CARD_THRESHOLD ? 2 : 1;
}

// When the leading large tiles wrap, an odd column would stay empty for two rows.
// Fit another column inside this group instead of moving lower-ranked projects ahead.
export function projectColumns(items: ProjectItem[], columns: number) {
  const next = items[Math.floor(columns / 2)];
  return columns % 2 === 1 && next && projectSpan(next) === 2 ? columns + 1 : columns;
}

export function projectLogoSize(project: ProjectItem, category: Category) {
  // The unfiltered category stays sorted, so searching never changes the scale.
  const peak = category.projects[0]?.openrank?.value;
  if (!peak) return 34;
  const weight = Math.log1p(project.openrank?.value ?? 0) / Math.log1p(peak);
  return 24 + Math.round(16 * weight);
}

interface Group {
  category: Category;
  items: ProjectItem[];
  cells: number;
}

export function buildLandscape(domain: Category, category: string, query: string) {
  const keyword = query.trim().toLowerCase();
  const algorithm = keyword.replace(/[\s_-]+/g, '');
  const unique = new Set<string>();
  const sections: { parent: Category; groups: Group[] }[] = [];

  function group(label: Category): Group[] {
    const items = label.projects.filter(item => {
      const { name, name_zh, initiator, owner } = item;
      return !keyword || [name, name_zh, initiator?.name, initiator?.name_zh, owner]
        .some(value => value?.toLowerCase().includes(keyword))
        || (algorithm && item.meta?.cryptography?.algorithms.some(id => id.replace(/-/g, '').includes(algorithm)));
    });
    items.forEach(item => unique.add(item.id));
    // A 2×2 tile needs four grid cells but still counts as one project.
    const cells = items.reduce((sum, item) => sum + projectSpan(item) ** 2, 0);
    return items.length ? [{ category: label, items, cells }] : [];
  }

  function visit(parent: Category) {
    const children = parent.children.filter(child => parent !== domain || !category || slug(child) === category);
    const leaves = children.filter(child => !child.children.length);
    for (const child of children) {
      if (child.children.length) visit(child);
    }
    const groups = leaves.flatMap(group).sort((a, b) => b.items.length - a.items.length);
    // Projects can be attached to a branch directly, alongside narrower labels.
    if (parent !== domain || !category) groups.push(...group(parent));
    if (groups.length) sections.push({ parent, groups });
  }

  visit(domain);
  return { sections, count: unique.size };
}

// Pack whole project columns into a row, giving the next column to the group
// with the tallest remaining stack. Very large groups get their own row.
export function groupSpans(counts: number[], columns: number) {
  const spans: number[] = [];
  const maxGroups = Math.max(1, Math.min(3, Math.floor(columns / 2)));
  while (spans.length < counts.length) {
    const start = spans.length;
    let size = 1;
    while (size < maxGroups && start + size < counts.length &&
      counts[start + size - 1] < columns * 4 && counts[start + size] < columns * 4) size++;
    const row = Array<number>(size).fill(Math.min(columns, 2));
    for (let remaining = columns - size * 2; remaining > 0; remaining--) {
      let tallest = 0;
      for (let i = 1; i < size; i++) {
        if (counts[start + i] / row[i] > counts[start + tallest] / row[tallest]) tallest = i;
      }
      row[tallest]++;
    }
    spans.push(...row);
  }
  return spans;
}

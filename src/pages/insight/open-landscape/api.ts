import { z } from 'zod';
import { TREND_DATA_BASE } from '../api/constants';
import { getTrendDataFromJson } from '../domain/trends';

export const domains = [
  {
    id: ':technology/agentic_ai', name: 'Agentic AI',
    partner: { name: 'Agentic AI Landscape', href: 'https://insights.inclusion-ai.org/' },
  },
  {
    id: ':technology/database', name: 'Database', name_zh: '数据库',
    partner: { name: 'DB-Engines', href: 'https://db-engines.com/' },
  },
  {
    id: ':technology/cloud_native', name: 'Cloud Native', name_zh: '云原生',
    partner: { name: 'CNCF Landscape', href: 'https://landscape.cncf.io/' },
  },
  {
    id: ':technology/cryptography', name: 'Cryptography', name_zh: '密码学',
    partner: { name: 'Crypto-cbom', href: 'https://github.com/TheLabLens/crypto-cbom' },
  },
];

const label = z.object({
  id: z.string().regex(/^:[\w-]+(?:\/[\w-][\w.-]*)+$/),
  name: z.string(),
  name_zh: z.string().optional(),
  description: z.string().optional(),
  description_zh: z.string().optional(),
  type: z.string(),
  meta: z.object({
    cryptography: z.object({ algorithms: z.array(z.string()) }).optional().catch(undefined),
  }).optional(),
});

export type Label = z.infer<typeof label>;

const child = label.extend({
  initiators: z.array(label).optional(),
  owner: z.string().optional(),
  openrank: z.object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    value: z.number().nonnegative(),
  }).optional(),
  get children(): z.ZodOptional<z.ZodArray<typeof child>> {
    return z.array(child).optional();
  },
});

export type Child = z.infer<typeof child>;

const meta = label.omit({ type: true }).extend({
  label_type: z.literal('Tech-0'),
  children: z.array(child),
});

async function read(id: string, file: 'meta' | 'openrank', signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${TREND_DATA_BASE}${id.slice(1)}/${file}.json`, { signal });
  if (!response.ok) throw new Error(`OpenDigger HTTP ${response.status}`);
  return response.json();
}

export async function loadDomain(id: string, signal: AbortSignal) {
  const data = meta.parse(await read(id, 'meta', signal));
  if (data.id !== id) throw new Error('Unexpected technology label');
  return data;
}

const projectMeta = label.omit({ type: true }).extend({
  label_type: z.literal('Project'),
  labels: z.array(label).optional(),
});
const score = z.number().nonnegative();
const history = z.record(z.string(), z.union([score, z.object({ value: score }), z.object({ openrank: score })]));

// Share successful reads across categories for the lifetime of this page.
function cached<T>(load: (id: string, signal: AbortSignal) => Promise<T>) {
  const cache = new Map<string, T>();
  return async (id: string, signal: AbortSignal) => {
    const hit = cache.get(id);
    if (hit !== undefined) return hit;
    const data = await load(id, signal);
    if (!signal.aborted) cache.set(id, data);
    return data;
  };
}

export function createPreviewLoader() {
  return {
    metadata: cached(async (id, signal) => {
      const data = projectMeta.parse(await read(id, 'meta', signal));
      if (data.id !== id) throw new Error('Unexpected project label');
      return data;
    }),
    trend: cached(async (id, signal) => {
      const data = history.parse(await read(id, 'openrank', signal));
      return getTrendDataFromJson(data);
    }),
  };
}

export type PreviewLoader = ReturnType<typeof createPreviewLoader>;
export type ProjectMeta = z.infer<typeof projectMeta>;

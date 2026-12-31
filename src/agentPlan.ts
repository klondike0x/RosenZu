import { tr } from '@/i18n';
import { z } from 'zod';
import type { Road } from './Board';
import { combine, type Wire } from './routes';
import { markBounds } from './marks';

const title = z.string().trim().min(1).max(160);
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const schema = z
  .object({
    revision: z.string(),
    title: title.optional(),
    stages: z
      .array(
        z
          .object({
            key,
            title: title.optional(),
            after: z.array(key).max(20).optional(),
            tasks: z
              .array(z.object({ title, subtasks: z.array(title).max(20).optional() }).strict())
              .max(50)
              .optional(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
const stageKey = (index: number) => 's' + (index + 1);
export function snapshot(road: Road, revision: string) {
  const ids = road.stages.map((s) => s.id);
  const links = combine(ids, road.wires ?? []);
  return {
    revision,
    title: road.title,
    stages: road.stages.map((s, i) => ({
      key: stageKey(i),
      title: s.title,
      after: links
        .filter((l) => l.target === s.id && ids.includes(l.source))
        .map((l) => stageKey(ids.indexOf(l.source))),
      tasks: s.tasks.map((t) => ({
        title: t.title,
        status: t.status,
        subtasks: t.subtasks?.map((c) => ({ title: c.title, status: c.status })),
      })),
    })),
  };
}
const task = (title: string) => ({
  id: crypto.randomUUID(),
  title,
  status: 'План',
  note: '',
  date: '',
  url: '',
});
export function planRoad(road: Road, revision: string, raw: unknown): Road {
  const parsed = schema.safeParse(raw);
  if (!parsed.success || parsed.data.revision !== revision)
    throw Error(tr('План не соответствует формату или версия карты устарела.'));
  const plan = parsed.data;
  const existing = new Map(road.stages.map((s, i) => [stageKey(i), s]));
  const ordered = new Map<string, { id: string; depth: number }>();
  const oldIds = new Set(road.stages.map((s) => s.id));
  const wires: Wire[] = (road.wires ?? []).filter(
    (w) => !oldIds.has(w.source) || !oldIds.has(w.target),
  );
  const links = new Set<string>();
  const columns: number[] = [];
  let added = 0;
  const stages = plan.stages.map((row, i) => {
    if (ordered.has(row.key)) throw Error(tr('Ключ этапа повторяется.'));
    const old = existing.get(row.key);
    if (!old && !row.title) throw Error(tr('Новому этапу нужно название.'));
    const id = old?.id ?? crypto.randomUUID();
    const after = row.after ?? (i ? [plan.stages[i - 1].key] : []);
    if (new Set(after).size !== after.length) throw Error(tr('Связь указана дважды.'));
    let depth = 0;
    after.forEach((parent, index) => {
      const source = ordered.get(parent);
      if (!source) throw Error(tr('Предшественник должен идти раньше зависимого этапа.'));
      depth = Math.max(depth, source.depth + 1);
      const dashed = index > 0 || links.has(parent);
      wires.push({ source: source.id, target: id, from: 'right', to: 'left', dashed });
      links.add(parent);
    });
    ordered.set(row.key, { depth, id });
    columns[depth] = Math.max(columns[depth] ?? 0, old?.width ?? 510);
    const extra = (row.tasks ?? []).map((t) => {
      added += 1 + (t.subtasks?.length ?? 0);
      if (added > 500) throw Error(tr('В одном плане допускается до 500 новых задач и подзадач.'));
      return { ...task(t.title), subtasks: t.subtasks?.map(task) ?? [] };
    });
    return {
      description: '',
      ...old,
      id,
      title: row.title ?? old!.title,
      x: 0,
      y: 0,
      tasks: [...(old?.tasks ?? []), ...extra],
    };
  });
  for (const k of existing.keys())
    if (!ordered.has(k))
      throw Error(tr('Пропущен существующий этап. Удалять этапы через MCP нельзя.'));
  // Suppress default adjacent edges when the proposed graph branches.
  for (let i = 1; i < stages.length; i++) {
    const source = stages[i - 1].id,
      target = stages[i].id;
    if (!wires.some((w) => w.source === source && w.target === target))
      wires.push({
        source,
        target,
        from: 'right',
        to: 'left',
        auto: true,
        hidden: true,
        dashed: false,
      });
  }
  const top = Math.max(0, ...(road.annotations ?? []).map((m) => m.y + markBounds(m).height + 90));
  const nextY = columns.map(() => top);
  stages.forEach((s, i) => {
    const depth = ordered.get(plan.stages[i].key)!.depth;
    s.x = columns.slice(0, depth).reduce((x, w) => x + w + 160, 0);
    s.y = nextY[depth];
    const lines = (t: string) => Math.ceil(t.length / 28) + t.split('\n').length;
    nextY[depth] +=
      260 +
      20 * (lines(s.title) + lines(s.description)) +
      s.tasks.reduce(
        (n, t) =>
          n + 30 * lines(t.title) + (t.subtasks ?? []).reduce((a, c) => a + 30 * lines(c.title), 0),
        0,
      );
  });
  return { ...road, title: plan.title ?? road.title, stages, wires };
}

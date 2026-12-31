import { it, expect } from 'vitest';
import { snapshot, planRoad } from '@/agentPlan';
import { combine } from '@/routes';
import type { Road } from '@/Board';
const road: Road = {
  title: 'Пример',
  id: 'local',
  stages: [
    {
      id: 'secret',
      title: 'Начало',
      description: 'private',
      x: 110,
      y: 90,
      tasks: [
        { id: 'a', title: 'Проверка', note: 'private', url: 'private', date: '', status: 'Готово' },
      ],
    },
  ],
};
it('limits agent context to the shared task tree', () => {
  const data = JSON.stringify(snapshot(road, 'v1'));
  expect(data).not.toMatch(/secret|private|local/);
  expect(data).toContain('Проверка');
});
it('lays out a fork and join without default cross-links or lost progress', () => {
  const next = planRoad(road, 'v1', {
    revision: 'v1',
    stages: [
      { key: 's1' },
      { key: 'art', title: 'Арт', tasks: [{ title: 'Фон', subtasks: ['Цвет'] }] },
      { key: 'code', title: 'Код', after: ['s1'] },
      { key: 'ship', title: 'Релиз', after: ['art', 'code'] },
    ],
  });
  const [first, a, b, end] = next.stages;
  expect(first.tasks[0]).toEqual(road.stages[0].tasks[0]);
  expect(a.tasks[0].subtasks?.[0].title).toBe('Цвет');
  expect(road.stages[0].x).toBe(110);
  expect(a.x).toBe(b.x);
  expect(b.y).toBeGreaterThan(a.y);
  expect(end.x).toBeGreaterThan(a.x);
  const links = combine(
    next.stages.map((s) => s.id),
    next.wires!,
  );
  expect(links).toHaveLength(4);
  expect(links.some((l) => l.source === a.id && l.target === b.id)).toBe(false);
  expect(links.filter((l) => l.dashed)).toHaveLength(2);
});
it('rejects stale, destructive, circular or duplicate proposals', () => {
  for (const data of [
    { revision: 'old', stages: [{ key: 's1' }] },
    { revision: 'v1', stages: [{ key: 'x', title: 'Другой' }] },
    { revision: 'v1', stages: [{ key: 's1', after: ['s1'] }] },
    { revision: 'v1', stages: [{ key: 's1' }, { key: 's1' }] },
  ])
    expect(() => planRoad(road, 'v1', data)).toThrow();
});

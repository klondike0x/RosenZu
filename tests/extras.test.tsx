import { it, expect, beforeEach } from 'vitest';
import { render, fireEvent, screen, waitFor } from '@testing-library/react';
import { align, makeTemplate, duplicateRoad, findTasks, summary, arrange } from '@/road-tools';
import { setLanguage } from '@/i18n';
import { Board } from '@/Board';
import { AppProviders } from '@/app/providers';
import { combine, wirePath } from '@/routes';
beforeEach(() => setLanguage('en'));
it('restores a copy with internal connections and independent tasks', () => {
  const source = makeTemplate(0, true);
  const copy = duplicateRoad(source);
  expect(copy.id).not.toBe(source.id);
  expect(copy.wires?.[0].target).toBe(copy.stages[2].id);
  expect(copy.stages[0].tasks[0].id).not.toBe(source.stages[0].tasks[0].id);
  expect(summary(copy)).toMatchObject({ done: 3, total: 8 });
});
it('searches nested notes and counts only leaf deadlines', () => {
  const r = makeTemplate(2);
  const s = r.stages[0],
    t = s.tasks[0];
  t.subtasks = [
    { ...t, id: 'child', note: 'Unique note', date: '2025-01-01' },
    { ...t, id: 'done', status: 'Готово', date: '2025-01-01' },
  ];
  expect(findTasks(s, 'UNIQUE')[0].id).toBe('child');
  expect(summary(r, '2025-01-02')).toMatchObject({ total: 9, done: 1, late: [{ id: 'child' }] });
});
it('snaps by nearby edge and keeps the distant axis free', () => {
  const box = { x: 100, y: 100, width: 80, height: 80, id: 'ref' };
  expect(align({ ...box, id: 'move', x: 103, y: 200 }, [box], 5)).toEqual({
    position: { x: 100, y: 200 },
    guides: { x: 100 },
  });
});
it('opens a template, navigates the show, searches commands and exits focus', async () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.click(screen.getByText('Templates'));
  fireEvent.click(await screen.findByText('Game development'));
  await screen.findByTitle('Concept');
  fireEvent.keyDown(window, { code: 'F5' });
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByText('2 / 4 · Prototype')).toBeTruthy();
  fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.keyDown(window, { ctrlKey: true, code: 'KeyK' });
  const search = await screen.findByPlaceholderText('Find an action or stage…');
  fireEvent.change(search, { target: { value: 'Focus mode' } });
  fireEvent.keyDown(search, { key: 'Enter' });
  await waitFor(() => expect(document.querySelector('.desk.clean')).toBeTruthy());
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(document.querySelector('.desk.clean')).toBeNull();
});
it.each([500, 1000])('lays out, routes, searches and aggregates %i offline tasks', (count) => {
  const source = makeTemplate(1);
  const first = source.stages[0];
  source.stages = Array.from({ length: count / 20 }, (_, i) => ({
    ...first,
    id: String(i),
    tasks: Array.from({ length: 20 }, (_, j) => ({
      ...first.tasks[0],
      id: i + '-' + j,
      note: 'offline',
    })),
  }));

  const r = arrange(source, () => ({ height: 850 }));
  const boxes = r.stages.map((s) => ({ ...s, width: 510, height: 850 }));
  const paths = combine(
    r.stages.map((s) => s.id),
    r.wires ?? [],
  ).map((w) => wirePath(w, boxes));
  expect(paths.filter(Boolean)).toHaveLength(r.stages.length - 1);
  expect(r.stages.flatMap((s) => findTasks(s, 'offline'))).toHaveLength(count);
  expect(summary(r).total).toBe(count);
});

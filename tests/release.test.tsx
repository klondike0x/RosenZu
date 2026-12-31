import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { invoke } from '@tauri-apps/api/core';
import type * as TauriCore from '@tauri-apps/api/core';
import { AppProviders } from '@/app/providers';
import { Board, type Road } from '@/Board';
import { selectedObject, pasteObject } from '@/ObjectMenu';
vi.mock('@tauri-apps/api/core', async (importOriginal) => ({
  ...(await importOriginal<typeof TauriCore>()),
  isTauri: () => true,
  invoke: vi.fn(),
}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    listen: async () => () => {},
    onCloseRequested: async () => () => {},
  }),
}));
it('renders, searches and edits a restored library of 1,000 tasks', async () => {
  const stages = Array.from({ length: 50 }, (_, i) => ({
    ...base,
    id: 's' + i,
    title: 'Stage ' + i,
    x: 650 * i,
    tasks: Array.from({ length: 20 }, (_, j) => ({
      ...child,
      id: i + '-' + j,
      title: 'Item ' + i + '-' + j,
      note: 'note ' + i + '-' + j,
    })),
  }));
  vi.mocked(invoke).mockImplementation(async (op) =>
    op === 'restore_version' ? { path: '', roads: [{ ...road, stages }] } : null,
  );
  const { container } = render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  await waitFor(() => expect(container.querySelectorAll('.ticket')).toHaveLength(1000), {
    timeout: 15000,
  });
  fireEvent.change(container.querySelector('input[type=search]')!, {
    target: { value: 'note 49-19' },
  });
  expect(container.querySelectorAll('.task-hit')).toHaveLength(1);
  fireEvent.click(container.querySelector('[data-task="49-19"] input')!);
  expect(container.querySelector('[data-task="49-19"] input')).toBeChecked();
  fireEvent.keyDown(window, { ctrlKey: true, code: 'KeyZ' });
  expect(container.querySelector('[data-task="49-19"] input')).not.toBeChecked();
}, 20000);
it('preserves the current library on failed recent file load', async () => {
  vi.mocked(invoke).mockImplementation(async (op) => {
    if (op === 'restore_version') return { path: '', roads: [road] };
    if (op === 'recent_files') return [{ id: 1, path: 'old.sqlite' }];
    if (op === 'open_recent') throw Error('Missing library');
    return null;
  });
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  await screen.findByLabelText('Roadmap name');
  fireEvent.keyDown(window, { key: 'л', ctrlKey: true });
  fireEvent.click(await screen.findByText('Recent files'));
  fireEvent.click(await screen.findByText('old.sqlite'));
  await screen.findByText(/Missing library/);
  expect(screen.getByLabelText('Roadmap name')).toHaveValue('Release');
});
const base = { id: 'a', title: 'Art', x: 0, y: 0, description: '', tasks: [] };
const child = { id: 'c', title: 'Color', date: '', url: '', note: '', status: 'План' };
const road: Road = {
  id: 'r',
  title: 'Release',
  stages: [{ ...base, tasks: [{ ...child, id: 'b', subtasks: [child] }] }],
};
it('duplicates nested tasks with new ids and preserves the original', () => {
  const clone = pasteObject(road, selectedObject(road, ['a'])!)!;
  const copy = clone.road.stages[1];
  expect(copy.id).not.toBe('a');
  expect(copy.tasks[0].id).not.toBe('b');
  expect(copy.tasks[0].subtasks![0].id).not.toBe('c');
  expect(copy.tasks[0].subtasks![0].title).toBe('Color');
  const nested = pasteObject(road, selectedObject(road, ['a', 'c'])!)!;
  expect(nested.road.stages[0].tasks[0].subtasks).toHaveLength(2);
  expect(road.stages[0].tasks[0].subtasks).toHaveLength(1);
});
it('restores the last roadmap, saves edits once, and opens an older snapshot as a draft', async () => {
  localStorage.setItem('lastMap', 'r');
  const path = 'library.sqlite';
  const roads = [{ id: 'first', title: 'Other', stages: [] }, road];
  vi.mocked(invoke).mockImplementation(async (op, arg) => {
    if (op === 'restore_version')
      return (arg as { id: number | null }).id === null
        ? { path, roads }
        : { path: '', roads: [{ ...road, title: 'Old version' }] };
    if (op === 'list_versions') return [{ id: 8, path, stamp: 1, title: 'Old version' }];
    return null;
  });
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  const title = await screen.findByLabelText('Roadmap name');
  expect(title).toHaveValue('Release');
  fireEvent.change(title, { target: { value: 'Edit 1' } });
  fireEvent.change(title, { target: { value: 'Edit 2' } });
  await waitFor(
    () =>
      expect(invoke).toHaveBeenCalledWith('library', {
        path,
        autosave: true,
        roads: [roads[0], { ...road, title: 'Edit 2' }],
      }),
    { timeout: 3600 },
  );
  expect(vi.mocked(invoke).mock.calls.filter(([name]) => name === 'library')).toHaveLength(1);
  fireEvent.keyDown(screen.getByText('File'), { key: 'Enter' });
  fireEvent.click(await screen.findByText('Backups'));
  fireEvent.click(await screen.findByText('Old version'));
  await waitFor(() => expect(screen.getByLabelText('Roadmap name')).toHaveValue('Old version'));
  expect(invoke).toHaveBeenCalledWith('save_draft', { roads: [{ ...road, title: 'Old version' }] });
  expect(vi.mocked(invoke).mock.calls.filter(([name]) => name === 'library')).toHaveLength(1);
}, 7000);
it('saves an untitled library locally without a file prompt', async () => {
  vi.mocked(invoke).mockResolvedValue(null);
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.change(await screen.findByLabelText('Roadmap name'), { target: { value: 'Draft 1' } });
  await screen.findByText('Draft saved', {}, { timeout: 3500 });
  expect(invoke).toHaveBeenCalledWith('save_draft', {
    roads: [expect.objectContaining({ title: 'Draft 1' })],
  });
});

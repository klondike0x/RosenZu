import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/features/file/document';
import { resetRoadmapStore, useRoadmapStore } from '@/store/roadmapStore';

const store = () => useRoadmapStore.getState();

beforeEach(() => {
  resetRoadmapStore();
});

describe('milestones', () => {
  it('adds, renames and selects a milestone', () => {
    const id = store().addMilestone({ title: 'Запуск', status: 'in_progress', date: '2024-04-01' });
    const milestone = store().doc.milestones[0]!;

    expect(milestone).toMatchObject({
      id,
      title: 'Запуск',
      status: 'in_progress',
      date: '2024-04-01',
    });
    expect(store().selection).toEqual({ kind: 'milestone', id });
    expect(store().isDirty).toBe(true);

    store().updateMilestone(id, { title: 'Запуск 2.0' });
    expect(store().doc.milestones[0]!.title).toBe('Запуск 2.0');
  });

  it('clears a date when null is passed', () => {
    const id = store().addMilestone({ date: '2024-04-01' });
    store().updateMilestone(id, { date: null });
    expect(store().doc.milestones[0]).not.toHaveProperty('date');
  });

  it('removes its tasks and their links', () => {
    const milestoneId = store().addMilestone({ title: 'Этап' });
    const first = store().addTask(milestoneId);
    const second = store().addTask(milestoneId);
    const otherMilestone = store().addMilestone({ title: 'Другой' });
    const third = store().addTask(otherMilestone);
    store().addLink(first, third);
    store().addLink(first, second);

    expect(store().doc.links).toHaveLength(2);

    store().setSelection({ kind: 'milestone', id: milestoneId });
    store().removeMilestone(milestoneId);

    expect(store().doc.milestones).toHaveLength(1);
    expect(store().doc.tasks.map((task) => task.id)).toEqual([third]);
    expect(store().doc.links).toHaveLength(0);
    expect(store().selection).toBeNull();
  });
});

describe('tasks', () => {
  it('adds tasks with snapped positions inside the milestone', () => {
    const milestoneId = store().addMilestone();
    const id = store().addTask(milestoneId, { x: 13, y: 21 });
    const task = store().doc.tasks[0]!;

    expect(task).toMatchObject({ id, milestoneId, progress: 0, x: 16, y: 24 });
    expect(store().selection).toEqual({ kind: 'task', id });
  });

  it('clamps progress to 0..100 and rounds it', () => {
    const milestoneId = store().addMilestone();
    const id = store().addTask(milestoneId);

    store().updateTask(id, { progress: 140 });
    expect(store().doc.tasks[0]!.progress).toBe(100);

    store().updateTask(id, { progress: -10 });
    expect(store().doc.tasks[0]!.progress).toBe(0);

    store().updateTask(id, { progress: 42.6 });
    expect(store().doc.tasks[0]!.progress).toBe(43);

    store().updateTask(id, { progress: Number.NaN });
    expect(store().doc.tasks[0]!.progress).toBe(0);
  });

  it('moves a task without creating an undo step', () => {
    const milestoneId = store().addMilestone();
    const id = store().addTask(milestoneId, { x: 0, y: 0 });
    const before = store().past.length;

    store().setTaskPosition(id, 37, 61);

    expect(store().doc.tasks[0]).toMatchObject({ x: 40, y: 64 });
    expect(store().past.length).toBe(before);
    expect(store().isDirty).toBe(true);
  });

  it('removes a task together with its links', () => {
    const milestoneId = store().addMilestone();
    const first = store().addTask(milestoneId);
    const second = store().addTask(milestoneId);
    store().addLink(first, second);

    store().removeTask(first);

    expect(store().doc.tasks.map((task) => task.id)).toEqual([second]);
    expect(store().doc.links).toHaveLength(0);
  });
});

describe('subtasks', () => {
  function taskWithChecklist() {
    const milestoneId = store().addMilestone();
    const taskId = store().addTask(milestoneId);
    return { milestoneId, taskId };
  }

  it('adds checklist items and derives the task progress from them', () => {
    const { taskId } = taskWithChecklist();

    const first = store().addSubtask(taskId, '  Каркас экрана  ');
    const second = store().addSubtask(taskId, 'Панель свойств');
    const task = () => store().doc.tasks[0]!;

    expect(first).toBeTruthy();
    expect(task().subtasks).toEqual([
      { id: first, title: 'Каркас экрана', done: false },
      { id: second, title: 'Панель свойств', done: false },
    ]);
    expect(task().progress).toBe(0);

    store().updateSubtask(taskId, first!, { done: true });
    expect(task().progress).toBe(50);

    store().updateSubtask(taskId, second!, { done: true });
    expect(task().progress).toBe(100);
    expect(task().subtasks?.every((subtask) => subtask.done)).toBe(true);
  });

  it('ignores empty titles and unknown tasks', () => {
    const { taskId } = taskWithChecklist();

    expect(store().addSubtask(taskId, '   ')).toBeNull();
    expect(store().addSubtask('ghost', 'Шаг')).toBeNull();
    expect(store().doc.tasks[0]!.subtasks).toBeUndefined();
  });

  it('renames, reorders and removes checklist items', () => {
    const { taskId } = taskWithChecklist();
    const first = store().addSubtask(taskId, 'Первый')!;
    const second = store().addSubtask(taskId, 'Второй')!;
    const third = store().addSubtask(taskId, 'Третий')!;

    store().updateSubtask(taskId, second, { title: 'Второй, уточнённый' });
    store().setSubtaskOrder(taskId, [third, first, second]);
    expect(store().doc.tasks[0]!.subtasks?.map((subtask) => subtask.title)).toEqual([
      'Третий',
      'Первый',
      'Второй, уточнённый',
    ]);

    store().removeSubtask(taskId, first);
    expect(store().doc.tasks[0]!.subtasks?.map((subtask) => subtask.title)).toEqual([
      'Третий',
      'Второй, уточнённый',
    ]);
    // Nothing is marked as done, so the progress follows the remaining checklist.
    expect(store().doc.tasks[0]!.progress).toBe(0);
  });

  it('drops the checklist field when the last item is removed', () => {
    const { taskId } = taskWithChecklist();
    const only = store().addSubtask(taskId, 'Единственный')!;
    store().updateSubtask(taskId, only, { done: true });
    expect(store().doc.tasks[0]!.progress).toBe(100);

    store().removeSubtask(taskId, only);
    expect(store().doc.tasks[0]).not.toHaveProperty('subtasks');
  });

  it('records one undo step per checklist action', () => {
    const { taskId } = taskWithChecklist();
    const step = store().addSubtask(taskId, 'Шаг')!;
    const before = store().past.length;

    store().updateSubtask(taskId, step, { done: true });
    expect(store().past.length).toBe(before + 1);

    store().undo();
    expect(store().doc.tasks[0]!.subtasks?.[0]?.done).toBe(false);
  });
});

describe('priority', () => {
  it('sets and clears the task priority', () => {
    const milestoneId = store().addMilestone();
    const taskId = store().addTask(milestoneId);

    expect(store().doc.tasks[0]!.priority).toBeUndefined();

    store().setTaskPriority(taskId, 'high');
    expect(store().doc.tasks[0]!.priority).toBe('high');

    store().setTaskPriority(taskId, null);
    expect(store().doc.tasks[0]).not.toHaveProperty('priority');
  });

  it('can set the priority through updateTask as well', () => {
    const milestoneId = store().addMilestone();
    const taskId = store().addTask(milestoneId);

    store().updateTask(taskId, { priority: 'low' });
    expect(store().doc.tasks[0]!.priority).toBe('low');

    store().updateTask(taskId, { priority: null });
    expect(store().doc.tasks[0]).not.toHaveProperty('priority');
  });
});

describe('links', () => {
  it('rejects self, duplicate and unknown links', () => {
    const milestoneId = store().addMilestone();
    const first = store().addTask(milestoneId);
    const second = store().addTask(milestoneId);

    expect(store().addLink(first, first)).toMatchObject({ ok: false });
    expect(store().addLink(first, 'ghost')).toMatchObject({ ok: false });
    expect(store().addLink(first, second)).toMatchObject({ ok: true });
    // The reverse direction is the same connection for the user.
    expect(store().addLink(second, first)).toMatchObject({ ok: false });
    expect(store().doc.links).toHaveLength(1);
  });

  it('removes a link', () => {
    const milestoneId = store().addMilestone();
    const first = store().addTask(milestoneId);
    const second = store().addTask(milestoneId);
    const result = store().addLink(first, second);
    expect(result.id).toBeTruthy();

    store().removeLink(result.id!);
    expect(store().doc.links).toHaveLength(0);
  });
});

describe('history integration', () => {
  it('undoes and redoes edits', () => {
    const id = store().addMilestone({ title: 'Первый' });
    store().updateMilestone(id, { title: 'Второй' });

    expect(store().doc.milestones[0]!.title).toBe('Второй');

    store().undo();
    expect(store().doc.milestones[0]!.title).toBe('Первый');

    store().redo();
    expect(store().doc.milestones[0]!.title).toBe('Второй');
  });

  it('groups a drag gesture into a single undo step', () => {
    const milestoneId = store().addMilestone();
    const id = store().addTask(milestoneId, { x: 0, y: 0 });
    const stepsBefore = store().past.length;

    store().beginGesture();
    store().setTaskPosition(id, 40, 0);
    store().setTaskPosition(id, 80, 0);
    store().setTaskPosition(id, 120, 0);
    store().endGesture();

    expect(store().past.length).toBe(stepsBefore + 1);
    expect(store().doc.tasks[0]!.x).toBe(120);

    store().undo();
    expect(store().doc.tasks[0]!.x).toBe(0);
  });

  it('does not record a gesture that changed nothing', () => {
    const milestoneId = store().addMilestone();
    const id = store().addTask(milestoneId, { x: 0, y: 0 });
    const stepsBefore = store().past.length;

    store().beginGesture();
    store().setTaskPosition(id, 8, 8);
    store().setTaskPosition(id, 0, 0);
    store().endGesture();

    expect(store().past.length).toBe(stepsBefore);
    expect(store().gestureBaseline).toBeNull();
  });

  it('moves every task of a milestone frame', () => {
    const milestoneId = store().addMilestone();
    const first = store().addTask(milestoneId, { x: 0, y: 0 });
    const second = store().addTask(milestoneId, { x: 0, y: 200 });

    store().moveMilestoneTasks(milestoneId, 40, 16);

    const positions = store().doc.tasks.map((task) => `${task.id}:${task.x},${task.y}`);
    expect(positions).toEqual([`${first}:40,16`, `${second}:40,216`]);
  });

  it('keeps edits made while a field gesture is open out of the history', () => {
    const id = store().addMilestone({ title: 'Черновик' });
    const stepsBefore = store().past.length;

    store().beginGesture();
    store().updateMilestone(id, { title: 'Черновик 1' });
    store().updateMilestone(id, { title: 'Черновик 12' });
    store().updateMilestone(id, { title: 'Готово' });
    expect(store().past.length).toBe(stepsBefore);

    store().endGesture();

    expect(store().past.length).toBe(stepsBefore + 1);
    store().undo();
    expect(store().doc.milestones[0]!.title).toBe('Черновик');
  });

  it('drops the selection when the selected entity is undone away', () => {
    const id = store().addMilestone();
    expect(store().selection).toEqual({ kind: 'milestone', id });

    store().undo();
    expect(store().selection).toBeNull();
  });
});

describe('document lifecycle', () => {
  it('loads a document and resets history', () => {
    store().addMilestone();
    const doc = createEmptyDocument('Загруженная');

    store().loadDocument(doc, 'C:/maps/plan.rosenzu');

    expect(store().doc.title).toBe('Загруженная');
    expect(store().filePath).toBe('C:/maps/plan.rosenzu');
    expect(store().past).toEqual([]);
    expect(store().isDirty).toBe(false);
    expect(store().saveStatus).toBe('idle');
  });

  it('tracks save status', () => {
    store().addMilestone();
    expect(store().saveStatus).toBe('dirty');

    store().markSaving();
    expect(store().saveStatus).toBe('saving');

    store().markSaved('C:/maps/a.rosenzu');
    expect(store().saveStatus).toBe('saved');
    expect(store().isDirty).toBe(false);
    expect(store().filePath).toBe('C:/maps/a.rosenzu');
    expect(store().lastSavedAt).toBeTruthy();
  });

  it('keeps the path when markSaved gets no argument', () => {
    store().loadDocument(createEmptyDocument(), 'C:/maps/b.rosenzu');
    store().markSaved();
    expect(store().filePath).toBe('C:/maps/b.rosenzu');
  });

  it('resets everything on newDocument', () => {
    store().addMilestone();
    store().markSaveError('broken');
    store().newDocument('Свежая');

    expect(store().doc.title).toBe('Свежая');
    expect(store().doc.milestones).toEqual([]);
    expect(store().past).toEqual([]);
    expect(store().saveError).toBeNull();
    expect(store().filePath).toBeNull();
  });
});

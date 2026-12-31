import { describe, expect, it, vi } from 'vitest';
import {
  computeNextTaskPosition,
  computeMilestoneFrames,
  FRAME_PADDING,
  relaxTaskOverlaps,
  snapToGrid,
  taskCardHeight,
  TASK_VERTICAL_GAP,
  TASK_WIDTH,
} from '@/features/canvas/layout';
import { createEmptyDocument } from '@/features/file/document';
import type { Milestone, RoadmapDocument, Task } from '@/features/file/schema';

function milestone(id: string, overrides: Partial<Milestone> = {}): Milestone {
  return { id, title: `Этап ${id}`, status: 'planned', ...overrides };
}

function task(id: string, milestoneId: string, x: number, y: number, progress = 0): Task {
  return { id, milestoneId, title: `Задача ${id}`, progress, x, y, notes: '' };
}

function docWith(milestones: Milestone[], tasks: Task[]): RoadmapDocument {
  return { ...createEmptyDocument('Карта'), milestones, tasks };
}

describe('snapToGrid', () => {
  it('rounds to the nearest grid step', () => {
    expect(snapToGrid(0, 8)).toBe(0);
    expect(snapToGrid(-5, 8)).toBe(-8);
    expect(snapToGrid(11.9, 8)).toBe(8);
    expect(snapToGrid(13, 8)).toBe(16);
    expect(snapToGrid(13)).toBe(16);
  });
});

describe('computeMilestoneFrames', () => {
  it('wraps its tasks with a uniform padding and no header', () => {
    const doc = docWith(
      [milestone('m1')],
      [task('t1', 'm1', 100, 200), task('t2', 'm1', 400, 260)],
    );

    const [frame] = computeMilestoneFrames(doc);

    expect(frame).toBeDefined();
    expect(frame!.x).toBe(100 - FRAME_PADDING);
    expect(frame!.y).toBe(200 - FRAME_PADDING);
    expect(frame!.width).toBe(400 + TASK_WIDTH - 100 + FRAME_PADDING * 2);
    expect(frame!.height).toBe(260 + taskCardHeight(doc.tasks[1]!) - 200 + FRAME_PADDING * 2);
  });

  it('lays empty milestones out in a row below the occupied area', () => {
    const doc = docWith(
      [milestone('m1'), milestone('m2'), milestone('m3')],
      [task('t1', 'm1', 0, 0)],
    );

    const frames = computeMilestoneFrames(doc);
    const filled = frames.find((frame) => frame.milestoneId === 'm1');
    const empty = frames.filter((frame) => frame.milestoneId !== 'm1');

    expect(empty).toHaveLength(2);
    expect(empty[0]!.x).toBe(0);
    expect(empty[1]!.x).toBeGreaterThan(empty[0]!.x);
    expect(empty[0]!.y).toBe(filled!.y + filled!.height + 32);
    expect(empty[1]!.y).toBe(empty[0]!.y);
  });

  it('returns no frames for a document without milestones', () => {
    expect(computeMilestoneFrames(createEmptyDocument())).toEqual([]);
  });
});

describe('computeNextTaskPosition', () => {
  it('stacks a new task under the lowest task of the milestone', () => {
    const doc = docWith([milestone('m1')], [task('t1', 'm1', 10, 20), task('t2', 'm1', 30, 200)]);

    expect(computeNextTaskPosition(doc, 'm1')).toEqual({
      x: 32,
      y: snapToGrid(200 + taskCardHeight(doc.tasks[1]!) + TASK_VERTICAL_GAP),
    });
  });

  it('places the first task inside the empty frame', () => {
    const doc = docWith([milestone('m1')], []);

    const position = computeNextTaskPosition(doc, 'm1');

    expect(position.x).toBe(FRAME_PADDING);
    expect(position.y).toBe(snapToGrid(FRAME_PADDING));
  });

  it('falls back to the origin for an unknown milestone', () => {
    expect(computeNextTaskPosition(createEmptyDocument(), 'nope')).toEqual({ x: 0, y: 0 });
  });
});

describe('relaxTaskOverlaps', () => {
  it('moves cards saved for a shorter card size apart', () => {
    const doc = docWith(
      [milestone('m1')],
      [task('t1', 'm1', 0, 160), task('t2', 'm1', 0, 292), task('t3', 'm1', 0, 424)],
    );

    const repaired = relaxTaskOverlaps(doc);
    const ys = repaired.tasks.map((candidate) => candidate.y);
    const pitch = (id: string) =>
      taskCardHeight(doc.tasks.find((t) => t.id === id)!) + TASK_VERTICAL_GAP;

    expect(ys).toEqual([160, 160 + pitch('t1'), 160 + pitch('t1') + pitch('t2')]);
  });

  it('keeps a layout that already has enough room', () => {
    const cards = [
      task('t1', 'm1', 0, 0),
      task('t2', 'm1', TASK_WIDTH + 16, 0),
      task('t3', 'm1', 0, 0),
    ];
    // Same content, so the same height: stack the third card exactly one pitch lower.
    const pitch = taskCardHeight(cards[0]!) + TASK_VERTICAL_GAP;
    const doc = docWith([milestone('m1')], [cards[0]!, cards[1]!, { ...cards[2]!, y: pitch }]);

    expect(relaxTaskOverlaps(doc)).toBe(doc);
  });

  it('preserves the order of a column and the columns themselves', () => {
    const doc = docWith(
      [milestone('m1')],
      [
        task('first', 'm1', 0, 0),
        task('second', 'm1', 0, 100),
        task('third', 'm1', 0, 200),
        task('column', 'm1', 600, 0),
      ],
    );

    const repaired = relaxTaskOverlaps(doc);
    const column = repaired.tasks.filter((candidate) => candidate.x === 0).map((t) => t.id);

    expect(column).toEqual(['first', 'second', 'third']);
    expect(repaired.tasks.find((candidate) => candidate.id === 'column')!.y).toBe(0);
  });

  it('does not mutate the document it receives', () => {
    const doc = docWith([milestone('m1')], [task('t1', 'm1', 0, 0), task('t2', 'm1', 0, 10)]);
    const snapshot = JSON.stringify(doc);

    relaxTaskOverlaps(doc);

    expect(JSON.stringify(doc)).toBe(snapshot);
  });
});

describe('layout purity', () => {
  it('does not mutate the document', () => {
    const doc = docWith([milestone('m1')], [task('t1', 'm1', 5, 5)]);
    const snapshot = JSON.stringify(doc);
    const spy = vi.spyOn(JSON, 'parse');

    computeMilestoneFrames(doc);
    computeNextTaskPosition(doc, 'm1');

    expect(JSON.stringify(doc)).toBe(snapshot);
    spy.mockRestore();
  });
});

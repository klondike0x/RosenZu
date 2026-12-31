import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/features/file/document';
import {
  averageProgress,
  computeMilestoneProgress,
  computeMilestoneStats,
  computeOverallProgress,
  tasksOfMilestone,
} from '@/features/file/progress';
import type { Milestone, RoadmapDocument, Task } from '@/features/file/schema';

const milestone = (id: string): Milestone => ({ id, title: id, status: 'planned' });
const task = (id: string, milestoneId: string, progress: number): Task => ({
  id,
  milestoneId,
  title: id,
  progress,
  x: 0,
  y: 0,
});

function doc(milestones: Milestone[], tasks: Task[]): RoadmapDocument {
  return { ...createEmptyDocument('Прогресс'), milestones, tasks };
}

describe('averageProgress', () => {
  it('returns zero for an empty list instead of NaN', () => {
    expect(averageProgress([])).toBe(0);
  });

  it('rounds the mean', () => {
    expect(averageProgress([0, 50])).toBe(25);
    expect(averageProgress([33, 33, 34])).toBe(33);
    expect(averageProgress([100, 100])).toBe(100);
  });
});

describe('milestone progress', () => {
  it('derives progress only from tasks of that milestone', () => {
    const document = doc(
      [milestone('m1'), milestone('m2')],
      [task('t1', 'm1', 100), task('t2', 'm1', 50), task('t3', 'm2', 0)],
    );

    expect(tasksOfMilestone(document, 'm1').map((item) => item.id)).toEqual(['t1', 't2']);
    expect(computeMilestoneProgress(document, 'm1')).toBe(75);
    expect(computeMilestoneProgress(document, 'm2')).toBe(0);
  });

  it('treats an empty milestone as zero percent', () => {
    expect(computeMilestoneProgress(doc([milestone('m1')], []), 'm1')).toBe(0);
  });

  it('builds stats with done counts', () => {
    const document = doc(
      [milestone('m1'), milestone('m2')],
      [task('t1', 'm1', 100), task('t2', 'm1', 100), task('t3', 'm1', 10)],
    );

    expect(computeMilestoneStats(document)).toEqual([
      { milestoneId: 'm1', total: 3, done: 2, progress: 70 },
      { milestoneId: 'm2', total: 0, done: 0, progress: 0 },
    ]);
  });

  it('averages every task for the overall progress', () => {
    const document = doc(
      [milestone('m1')],
      [task('t1', 'm1', 100), task('t2', 'm1', 0), task('t3', 'missing', 50)],
    );

    expect(computeOverallProgress(document)).toBe(50);
  });
});

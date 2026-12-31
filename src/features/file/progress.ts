import type { Milestone, RoadmapDocument, Subtask, Task } from './schema';

export interface MilestoneStats {
  milestoneId: string;
  /** Number of tasks in the milestone. */
  total: number;
  /** Tasks at 100 percent. */
  done: number;
  /** Average task progress, rounded to a whole percent. */
  progress: number;
}

export interface SubtaskStats {
  /** Number of checklist items. */
  total: number;
  /** Items marked as done. */
  done: number;
  /** Percentage derived from the checklist; 0 for an empty list. */
  progress: number;
}

/** Progress of a checklist: the share of completed items, rounded to a whole percent. */
export function computeSubtaskStats(subtasks: readonly Subtask[]): SubtaskStats {
  const total = subtasks.length;
  const done = subtasks.filter((subtask) => subtask.done).length;
  return { total, done, progress: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** Rounded average of task progress. An empty list means zero progress, never NaN. */
export function averageProgress(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sum = values.reduce((total, value) => total + value, 0);
  return Math.round(sum / values.length);
}

export function tasksOfMilestone(doc: RoadmapDocument, milestoneId: string): Task[] {
  return doc.tasks.filter((task) => task.milestoneId === milestoneId);
}

/** Milestone progress is never stored in the file: it is always derived from its tasks. */
export function computeMilestoneProgress(doc: RoadmapDocument, milestoneId: string): number {
  return averageProgress(tasksOfMilestone(doc, milestoneId).map((task) => task.progress));
}

export function computeMilestoneStats(doc: RoadmapDocument): MilestoneStats[] {
  return doc.milestones.map((milestone) => {
    const tasks = tasksOfMilestone(doc, milestone.id);
    return {
      milestoneId: milestone.id,
      total: tasks.length,
      done: tasks.filter((task) => task.progress >= 100).length,
      progress: averageProgress(tasks.map((task) => task.progress)),
    };
  });
}

/** Overall map progress: average over every task, including tasks without a milestone. */
export function computeOverallProgress(doc: RoadmapDocument): number {
  return averageProgress(doc.tasks.map((task) => task.progress));
}

export function findMilestone(doc: RoadmapDocument, id: string): Milestone | undefined {
  return doc.milestones.find((milestone) => milestone.id === id);
}

export function findTask(doc: RoadmapDocument, id: string): Task | undefined {
  return doc.tasks.find((task) => task.id === id);
}

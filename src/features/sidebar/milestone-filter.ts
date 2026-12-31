import { tasksOfMilestone } from '@/features/file/progress';
import type { Milestone, RoadmapDocument } from '@/features/file/schema';

/** Filter of the milestone list in the sidebar. */
export type MilestoneFilter = 'all' | 'active' | 'done';

export const MILESTONE_FILTERS: ReadonlyArray<{ value: MilestoneFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'done', label: 'Готовые' },
];

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

/** A milestone matches when its title or one of its task titles contains the query. */
export function matchesQuery(doc: RoadmapDocument, milestone: Milestone, query: string): boolean {
  const needle = normalize(query);
  if (!needle) return true;
  if (normalize(milestone.title).includes(needle)) return true;
  return tasksOfMilestone(doc, milestone.id).some((task) => normalize(task.title).includes(needle));
}

/** A done milestone is finished; planned, in-progress and blocked ones are still active work. */
export function matchesFilter(milestone: Milestone, filter: MilestoneFilter): boolean {
  if (filter === 'done') return milestone.status === 'done';
  if (filter === 'active') return milestone.status !== 'done';
  return true;
}

/** Milestones of the sidebar list, in document order. */
export function filterMilestones(
  doc: RoadmapDocument,
  query: string,
  filter: MilestoneFilter,
): Milestone[] {
  return doc.milestones.filter(
    (milestone) => matchesFilter(milestone, filter) && matchesQuery(doc, milestone, query),
  );
}

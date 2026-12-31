import type { MilestoneStats } from '@/features/file/progress';
import type { Milestone } from '@/features/file/schema';
import type { Selection } from '@/store/roadmapStore';
import { MilestoneRow } from './MilestoneRow';

const NO_TASKS: MilestoneStats = { milestoneId: '', total: 0, done: 0, progress: 0 };

/**
 * Milestone list of the sidebar, or a hint when the search and the filter leave nothing.
 * Extracted from the panel so the panel itself stays a thin composition.
 */
export function MilestoneList({
  milestones,
  statsById,
  flaggedIds,
  selection,
  totalCount,
  hasFilters,
  onSelect,
  onReset,
}: {
  milestones: Milestone[];
  statsById: Map<string, MilestoneStats>;
  flaggedIds: Set<string>;
  selection: Selection;
  /** Milestones in the whole document, used to tell an empty map from an empty result. */
  totalCount: number;
  hasFilters: boolean;
  onSelect(id: string): void;
  onReset(): void;
}) {
  if (milestones.length === 0) {
    return (
      <p className="px-2 py-2 text-xs leading-relaxed text-muted-foreground">
        {totalCount === 0 ? 'Этапов пока нет. Добавьте первый на холсте.' : 'Ничего не найдено.'}
        {hasFilters ? (
          <button type="button" onClick={onReset} className="ml-1 text-primary hover:underline">
            Сбросить
          </button>
        ) : null}
      </p>
    );
  }

  return (
    <ul className="space-y-0.5">
      {milestones.map((milestone) => (
        <li key={milestone.id}>
          <MilestoneRow
            milestone={milestone}
            stats={statsById.get(milestone.id) ?? NO_TASKS}
            selected={selection?.kind === 'milestone' && selection.id === milestone.id}
            flagged={flaggedIds.has(milestone.id)}
            onSelect={() => onSelect(milestone.id)}
          />
        </li>
      ))}
    </ul>
  );
}

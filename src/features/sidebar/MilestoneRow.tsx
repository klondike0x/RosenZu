import { Check, Flag } from 'lucide-react';
import type { MilestoneStats } from '@/features/file/progress';
import type { Milestone } from '@/features/file/schema';
import { formatIsoDateShort } from '@/lib/format';
import { STATUS_META } from '@/lib/status';
import { cn } from '@/lib/utils';

/**
 * One milestone of the sidebar list: a round status marker, the title, a flag when the
 * milestone has a deadline (filled when it also has urgent work) and the `done/total` counter.
 */
export function MilestoneRow({
  milestone,
  stats,
  selected,
  flagged,
  onSelect,
}: {
  milestone: Milestone;
  stats: MilestoneStats;
  selected: boolean;
  flagged: boolean;
  onSelect(): void;
}) {
  const status = STATUS_META[milestone.status];
  const done = milestone.status === 'done';
  const date = formatIsoDateShort(milestone.date);
  const title = milestone.title.trim() || 'Без названия';
  const hint = [status.label, date ? `до ${date}` : null, `${stats.done} из ${stats.total}`]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      title={hint}
      className={cn(
        'group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors',
        selected
          ? 'bg-accent/70 text-foreground'
          : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
      )}
    >
      <span
        className={cn(
          'grid size-[15px] shrink-0 place-items-center rounded-full border',
          done ? 'border-status-done bg-status-done text-background' : 'border-muted-foreground/40',
        )}
        aria-hidden
      >
        {done ? <Check className="size-2.5" strokeWidth={3.5} /> : null}
      </span>

      <span className="min-w-0 flex-1 truncate text-[13px] leading-5">{title}</span>

      {date ? (
        <Flag
          className={cn(
            'size-3 shrink-0',
            flagged ? 'text-priority-high' : 'text-muted-foreground/60',
          )}
          aria-hidden
        />
      ) : null}

      <span
        className={cn(
          'shrink-0 text-[11px] tabular-nums',
          done ? 'text-status-done' : 'text-muted-foreground',
        )}
      >
        {stats.done}/{stats.total}
      </span>
    </button>
  );
}

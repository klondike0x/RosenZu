import { memo } from 'react';
import { motion } from 'framer-motion';
import { CalendarClock, ListPlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatIsoDate, pluralize } from '@/lib/format';
import { STATUS_META } from '@/lib/status';
import { cn } from '@/lib/utils';
import type { Milestone } from '@/features/file/schema';

export interface MilestoneFrameCardProps {
  milestone: Milestone;
  progress: number;
  taskCount: number;
  doneCount: number;
  selected: boolean;
  onAddTask(): void;
  onDelete(): void;
}

/**
 * Presentational milestone group. The reference shows a card standing on the canvas without a
 * box around it, so the frame is a layout group only: a caption strip above the cards that
 * appears on hover, a dashed outline for the selected stage, and a dashed placeholder while the
 * stage has no tasks. The caption is the only place where the stage can be grabbed or managed.
 *
 * It is intentionally free of React Flow: the canvas passes data and callbacks, tests render it
 * directly.
 */
export const MilestoneFrameCard = memo(function MilestoneFrameCard({
  milestone,
  progress,
  taskCount,
  doneCount,
  selected,
  onAddTask,
  onDelete,
}: MilestoneFrameCardProps) {
  const status = STATUS_META[milestone.status];
  const StatusIcon = status.icon;
  const date = formatIsoDate(milestone.date);
  const isEmpty = taskCount === 0;

  return (
    <motion.section
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      aria-label={`Этап «${milestone.title || 'Без названия'}», ${status.label}`}
      className={cn(
        'group/frame relative flex h-full w-full flex-col rounded-[18px] border border-transparent transition-colors',
        selected
          ? 'border-dashed border-primary/45'
          : 'hover:border-dashed hover:border-frame-border/70',
      )}
    >
      <div
        className={cn(
          'flex h-6 shrink-0 items-center gap-2 px-0.5 transition-opacity',
          isEmpty
            ? 'opacity-100'
            : 'opacity-0 focus-within:opacity-100 group-hover/frame:opacity-100',
          selected && 'opacity-100',
        )}
      >
        <span className="truncate text-[11px] font-semibold uppercase leading-4 tracking-[0.14em] text-muted-foreground/85">
          {milestone.title || 'Без названия'}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground/85">
          <StatusIcon className={cn('size-3', status.textClassName)} aria-hidden />
          {status.label}
        </span>
        <span className="shrink-0 text-[11px] leading-4 tabular-nums text-muted-foreground/85">
          {progress}% · {doneCount}/{taskCount}{' '}
          {pluralize(taskCount, ['задача', 'задачи', 'задач'])}
        </span>
        {date ? (
          <span className="hidden shrink-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground/75 xl:inline-flex">
            <CalendarClock className="size-3" aria-hidden />
            {date}
          </span>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="nodrag size-6"
                onClick={(event) => {
                  event.stopPropagation();
                  onAddTask();
                }}
                aria-label="Добавить задачу в этап"
              >
                <ListPlus />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Добавить задачу</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="nodrag size-6 text-muted-foreground hover:text-destructive"
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete();
                }}
                aria-label="Удалить этап"
              >
                <Trash2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Удалить этап</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {isEmpty ? (
        <div className="mt-1 flex min-h-0 flex-1 items-center justify-center rounded-[18px] border border-dashed border-frame-border/80 bg-card/30 px-4 text-center text-[12px] leading-5 text-muted-foreground">
          Пока нет задач
        </div>
      ) : null}
    </motion.section>
  );
});

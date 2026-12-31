import { memo } from 'react';
import { motion, Reorder, useDragControls } from 'framer-motion';
import { Check, GripVertical, X } from 'lucide-react';
import { ProgressLine } from '@/components/progress-line';
import { computeSubtaskStats } from '@/features/file/progress';
import {
  subtasksOf,
  type Milestone,
  type MilestoneStatus,
  type Subtask,
  type Task,
} from '@/features/file/schema';
import { cn } from '@/lib/utils';
import { SubtaskComposer, TaskFooter, TaskStatusMenu, TaskTitleRow } from './taskCardParts';

export interface TaskCardProps {
  task: Task;
  /** Null when the task points at a milestone that no longer exists. */
  milestone: Milestone | null;
  selected: boolean;
  onDelete(): void;
  onAddSubtask(title: string): void;
  onToggleSubtask(id: string): void;
  onRemoveSubtask(id: string): void;
  onReorderSubtasks(ids: string[]): void;
  onStatusChange(status: MilestoneStatus): void;
}

function progressTone(progress: number): string {
  if (progress >= 100) return 'bg-status-done';
  if (progress > 0) return 'bg-status-in_progress';
  return 'bg-status-planned';
}

/**
 * Presentational task card. It mirrors the reference card: a milestone eyebrow with the status
 * pill, a checked title, the description from the notes, the progress row, the subtask
 * checklist and a footer with the milestone date and the priority flag.
 *
 * The card takes the height that `taskCardHeight` computes for it, so the milestone frame maths
 * stay exact; a long checklist scrolls inside its own area.
 */
export const TaskCard = memo(function TaskCard({
  task,
  milestone,
  selected,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onRemoveSubtask,
  onReorderSubtasks,
  onStatusChange,
}: TaskCardProps) {
  const subtasks = subtasksOf(task);
  const stats = computeSubtaskStats(subtasks);
  const isDone = task.progress >= 100;
  const notes = task.notes?.trim() ?? '';

  const handleReorder = (next: Subtask[]) => {
    const ids = next.map((subtask) => subtask.id);
    const current = subtasks.map((subtask) => subtask.id);
    if (ids.join('|') !== current.join('|')) onReorderSubtasks(ids);
  };

  return (
    <motion.article
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      aria-label={`Задача «${task.title || 'Без названия'}», прогресс ${task.progress}%`}
      className={cn(
        'group/node flex h-full w-full flex-col gap-3 overflow-hidden rounded-2xl border bg-card p-[18px] text-card-foreground shadow-card transition-colors',
        selected
          ? 'border-primary/80 ring-1 ring-primary/45'
          : 'border-border hover:border-primary/40',
      )}
    >
      <header className="flex shrink-0 items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase leading-4 tracking-[0.14em] text-muted-foreground/75">
          {milestone?.title || 'Без этапа'}
        </p>
        <TaskStatusMenu milestone={milestone} onStatusChange={onStatusChange} />
      </header>

      <TaskTitleRow title={task.title || 'Без названия'} done={isDone} />

      {notes ? (
        <p className="line-clamp-4 shrink-0 text-[13px] leading-5 text-muted-foreground">{notes}</p>
      ) : null}

      <div className="flex shrink-0 items-center gap-2">
        <ProgressLine
          value={task.progress}
          label={`Прогресс задачи «${task.title || 'Без названия'}»`}
          className="h-2"
          barClassName={progressTone(task.progress)}
        />
        <span className="shrink-0 text-[12px] font-semibold leading-4 tabular-nums text-muted-foreground">
          {stats.total > 0 ? `${stats.done} из ${stats.total}` : `${task.progress}%`}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1">
        {subtasks.length > 0 ? (
          <Reorder.Group
            axis="y"
            values={subtasks}
            onReorder={handleReorder}
            className="nowheel min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5"
          >
            {subtasks.map((subtask) => (
              <SubtaskRow
                key={subtask.id}
                subtask={subtask}
                onToggle={() => onToggleSubtask(subtask.id)}
                onRemove={() => onRemoveSubtask(subtask.id)}
              />
            ))}
          </Reorder.Group>
        ) : (
          <div className="min-h-0 flex-1" />
        )}

        <SubtaskComposer onAdd={onAddSubtask} />
      </div>

      <TaskFooter
        milestoneDate={milestone?.date ?? null}
        priority={task.priority}
        onDelete={onDelete}
      />
    </motion.article>
  );
});

interface SubtaskRowProps {
  subtask: Subtask;
  onToggle(): void;
  onRemove(): void;
}

/** One checklist row: a drag handle, a round checkbox, the title and a hover-only remove action. */
function SubtaskRow({ subtask, onToggle, onRemove }: SubtaskRowProps) {
  const controls = useDragControls();

  return (
    <Reorder.Item
      value={subtask}
      dragListener={false}
      dragControls={controls}
      whileDrag={{ scale: 1.02, zIndex: 20 }}
      className="nodrag group/subtask flex items-center gap-2 rounded-md px-1 py-1 hover:bg-secondary/40"
    >
      <button
        type="button"
        aria-label={`Переместить подзадачу «${subtask.title}»`}
        onPointerDown={(event) => controls.start(event)}
        className="nodrag shrink-0 cursor-grab touch-none text-muted-foreground/40 transition-colors hover:text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>

      <button
        type="button"
        role="checkbox"
        aria-checked={subtask.done}
        aria-label={subtask.title}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={cn(
          'nodrag flex size-[18px] shrink-0 items-center justify-center rounded-full border transition-colors',
          subtask.done
            ? 'border-status-done bg-status-done text-background'
            : 'border-muted-foreground/40 text-transparent hover:border-status-done/70',
        )}
      >
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </button>

      <span
        title={subtask.title}
        className={cn(
          'min-w-0 flex-1 truncate text-[13px] leading-[22px]',
          subtask.done ? 'text-muted-foreground' : 'text-card-foreground',
        )}
      >
        {subtask.title}
      </span>

      <button
        type="button"
        aria-label={`Удалить подзадачу «${subtask.title}»`}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        className="nodrag shrink-0 text-muted-foreground/60 opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/subtask:opacity-100"
      >
        <X className="size-4" aria-hidden />
      </button>
    </Reorder.Item>
  );
}

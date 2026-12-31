import { useState, type KeyboardEvent } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Milestone, MilestoneStatus, Task } from '@/features/file/schema';
import { formatIsoDateShort } from '@/lib/format';
import { PRIORITY_META } from '@/lib/priority';
import { STATUS_META, STATUS_OPTIONS } from '@/lib/status';
import { cn } from '@/lib/utils';

/**
 * The parts a task card is built from. They are separate components so the card itself stays
 * readable: each block owns one branch of the card and is reused by the card alone.
 */

interface TaskStatusMenuProps {
  /** Null when the task points at a milestone that no longer exists. */
  milestone: Milestone | null;
  onStatusChange(status: MilestoneStatus): void;
}

/** Status pill above the title: opens the milestone status menu, or names the missing milestone. */
export function TaskStatusMenu({ milestone, onStatusChange }: TaskStatusMenuProps) {
  const status = milestone ? STATUS_META[milestone.status] : null;

  if (!milestone || !status) {
    return (
      <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 text-[11px] leading-4 text-muted-foreground">
        Без этапа
      </span>
    );
  }

  const StatusIcon = status.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Статус этапа: ${status.label}`}
          className={cn(
            'nodrag inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 transition-[filter] hover:brightness-105',
            status.solidBadgeClassName,
          )}
        >
          <StatusIcon className="size-3" aria-hidden />
          {status.label}
          <ChevronDown className="size-3 opacity-70" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuLabel>Статус этапа</DropdownMenuLabel>
        {STATUS_OPTIONS.map((option) => (
          <DropdownMenuItem key={option.value} onSelect={() => onStatusChange(option.value)}>
            <option.icon className={cn('size-3.5', option.textClassName)} aria-hidden />
            {option.label}
            {option.value === milestone.status ? (
              <Check className="ml-auto size-3.5 text-muted-foreground" aria-hidden />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface TaskTitleRowProps {
  title: string;
  done: boolean;
}

/** Title row: a finished task is muted and struck through, like in the reference. */
export function TaskTitleRow({ title, done }: TaskTitleRowProps) {
  return (
    <div className="flex shrink-0 items-start gap-2.5">
      {done ? (
        <CheckCircle2 className="mt-1 size-5 shrink-0 text-status-done" aria-hidden />
      ) : (
        <CircleDashed className="mt-1 size-5 shrink-0 text-status-planned" aria-hidden />
      )}
      <h3
        className={cn(
          'line-clamp-2 min-w-0 flex-1 text-[17px] font-semibold leading-6 tracking-[-0.01em]',
          done && 'text-muted-foreground line-through decoration-status-done/60 decoration-2',
        )}
      >
        {title}
      </h3>
    </div>
  );
}

interface TaskFooterProps {
  /** Milestone date in `YYYY-MM-DD`; the footer formats it for its compact line. */
  milestoneDate: string | null;
  priority: Task['priority'];
  onDelete(): void;
}

/** Footer with the milestone date, the priority flag and the hover-only delete action. */
export function TaskFooter({ milestoneDate, priority, onDelete }: TaskFooterProps) {
  const date = formatIsoDateShort(milestoneDate);
  const meta = priority ? PRIORITY_META[priority] : null;
  const PriorityIcon = meta?.icon;

  return (
    <footer className="flex shrink-0 items-center gap-2 border-t border-border/60 pt-3 text-[12px] leading-[18px] text-muted-foreground">
      {date ? (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <CalendarDays className="size-4 shrink-0" aria-hidden />
          <span className="truncate">до {date}</span>
        </span>
      ) : null}

      {meta && PriorityIcon ? (
        <span
          className={cn('ml-auto inline-flex shrink-0 items-center gap-1.5', meta.textClassName)}
          title={meta.hint}
        >
          <PriorityIcon className="size-4" aria-hidden />
          {meta.label}
        </span>
      ) : null}

      <Button
        variant="ghost"
        size="icon-sm"
        className={cn(
          'nodrag size-5 text-muted-foreground/70 opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/node:opacity-100',
          !meta && 'ml-auto',
        )}
        onClick={(event) => {
          event.stopPropagation();
          onDelete();
        }}
        aria-label="Удалить задачу"
      >
        <Trash2 className="size-3" />
      </Button>
    </footer>
  );
}

interface SubtaskComposerProps {
  onAdd(title: string): void;
}

/** "Add a subtask" row: a button that turns into one-line input; blur commits the draft. */
export function SubtaskComposer({ onAdd }: SubtaskComposerProps) {
  const [isAdding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const closeDraft = () => {
    setDraft('');
    setAdding(false);
  };

  const commitDraft = () => {
    const title = draft.trim();
    if (title) onAdd(title);
    closeDraft();
  };

  const handleDraftKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      // Blur commits the draft: one code path for the keyboard and the pointer.
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeDraft();
    }
  };

  if (isAdding) {
    return (
      <div className="nodrag flex shrink-0 items-center gap-1.5">
        <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <input
          autoFocus
          value={draft}
          placeholder="Новая подзадача"
          aria-label="Название новой подзадачи"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleDraftKeyDown}
          onBlur={commitDraft}
          className="nodrag h-7 min-w-0 flex-1 rounded bg-transparent text-[13px] leading-[22px] outline-none placeholder:text-muted-foreground/60"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className="nodrag flex shrink-0 items-center gap-1.5 rounded text-[13px] leading-[22px] text-muted-foreground transition-colors hover:text-foreground"
    >
      <Plus className="size-3.5" aria-hidden />
      Добавить подзадачу
    </button>
  );
}

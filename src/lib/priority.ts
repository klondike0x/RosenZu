import { Flag, type LucideIcon } from 'lucide-react';
import { TASK_PRIORITIES, type TaskPriority } from '@/features/file/schema';

/**
 * Priority is a second, independent axis next to the milestone status: a task can be
 * "в работе" and still have a high priority. Colour is always paired with the label and
 * the flag icon, so the card stays readable when colour is not available.
 */
export interface PriorityMeta {
  label: string;
  hint: string;
  icon: LucideIcon;
  textClassName: string;
  badgeClassName: string;
}

export const PRIORITY_META: Record<TaskPriority, PriorityMeta> = {
  low: {
    label: 'Низкий приоритет',
    hint: 'Можно сделать позже остальных',
    icon: Flag,
    textClassName: 'text-priority-low',
    badgeClassName: 'border-priority-low/30 bg-priority-low/10 text-priority-low',
  },
  medium: {
    label: 'Средний приоритет',
    hint: 'Важно, но не срочно',
    icon: Flag,
    textClassName: 'text-priority-medium',
    badgeClassName: 'border-priority-medium/30 bg-priority-medium/10 text-priority-medium',
  },
  high: {
    label: 'Высокий приоритет',
    hint: 'Браться в первую очередь',
    icon: Flag,
    textClassName: 'text-priority-high',
    badgeClassName: 'border-priority-high/30 bg-priority-high/10 text-priority-high',
  },
};

export const PRIORITY_OPTIONS = TASK_PRIORITIES.map((value) => ({
  value,
  ...PRIORITY_META[value],
}));

import { Ban, CheckCircle2, CircleDashed, Clock3, type LucideIcon } from 'lucide-react';
import type { MilestoneStatus } from '@/features/file/schema';

export interface StatusMeta {
  label: string;
  /** Short description used in tooltips and in the properties panel. */
  hint: string;
  icon: LucideIcon;
  /** Badge classes: colour is always doubled by the icon and the label. */
  badgeClassName: string;
  /** Solid pill used on the task card, as in the reference: filled with the status colour. */
  solidBadgeClassName: string;
  dotClassName: string;
  textClassName: string;
  /** Colour used by canvas edges and frame accents. */
  accent: string;
}

export const STATUS_META: Record<MilestoneStatus, StatusMeta> = {
  planned: {
    label: 'Запланирован',
    hint: 'Ещё не начат',
    icon: CircleDashed,
    badgeClassName: 'border-status-planned/30 bg-status-planned/10 text-status-planned',
    solidBadgeClassName: 'border-transparent bg-status-planned text-white dark:text-background',
    dotClassName: 'bg-status-planned',
    textClassName: 'text-status-planned',
    accent: 'hsl(var(--status-planned))',
  },
  in_progress: {
    label: 'В работе',
    hint: 'Идёт работа',
    icon: Clock3,
    badgeClassName: 'border-status-in_progress/30 bg-status-in_progress/10 text-status-in_progress',
    solidBadgeClassName: 'border-transparent bg-status-in_progress text-white dark:text-background',
    dotClassName: 'bg-status-in_progress',
    textClassName: 'text-status-in_progress',
    accent: 'hsl(var(--status-in-progress))',
  },
  done: {
    label: 'Готово',
    hint: 'Все задачи выполнены',
    icon: CheckCircle2,
    badgeClassName: 'border-status-done/30 bg-status-done/10 text-status-done',
    solidBadgeClassName: 'border-transparent bg-status-done text-white dark:text-background',
    dotClassName: 'bg-status-done',
    textClassName: 'text-status-done',
    accent: 'hsl(var(--status-done))',
  },
  blocked: {
    label: 'Заблокирован',
    hint: 'Работа остановлена',
    icon: Ban,
    badgeClassName: 'border-status-blocked/30 bg-status-blocked/10 text-status-blocked',
    solidBadgeClassName: 'border-transparent bg-status-blocked text-white dark:text-background',
    dotClassName: 'bg-status-blocked',
    textClassName: 'text-status-blocked',
    accent: 'hsl(var(--status-blocked))',
  },
};

export const STATUS_OPTIONS = Object.entries(STATUS_META).map(([value, meta]) => ({
  value: value as MilestoneStatus,
  ...meta,
}));

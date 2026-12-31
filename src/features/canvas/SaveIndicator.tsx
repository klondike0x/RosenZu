import {
  CheckCircle2,
  CircleAlert,
  FileText,
  Loader2,
  PencilLine,
  type LucideIcon,
} from 'lucide-react';
import { formatIsoTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useRoadmapStore, type RoadmapState } from '@/store/roadmapStore';

interface IndicatorState {
  label: string;
  icon: LucideIcon;
  tone: string;
  title?: string;
}

type IndicatorSource = Pick<RoadmapState, 'saveStatus' | 'lastSavedAt' | 'filePath' | 'saveError'>;

function describeState(state: IndicatorSource): IndicatorState {
  const savedTime = formatIsoTime(state.lastSavedAt);

  switch (state.saveStatus) {
    case 'saving':
      return { label: 'Сохранение…', icon: Loader2, tone: 'text-muted-foreground' };
    case 'saved':
      return {
        label: savedTime ? `Сохранено в ${savedTime}` : 'Сохранено',
        icon: CheckCircle2,
        tone: 'text-status-done',
        title: state.filePath ?? 'Черновик хранится локально в приложении',
      };
    case 'dirty':
      return {
        label: state.filePath ? 'Есть несохранённые изменения' : 'Черновик ещё не сохранён в файл',
        icon: PencilLine,
        tone: 'text-status-blocked',
      };
    case 'error':
      return {
        label: 'Не удалось сохранить',
        icon: CircleAlert,
        tone: 'text-destructive',
        title: state.saveError ?? undefined,
      };
    default:
      return {
        // Without a path the map only exists in the application (new map, or a file opened
        // in the browser build, which never reports its path back).
        label: state.filePath ? 'Файл открыт' : 'Локальный черновик',
        icon: FileText,
        tone: 'text-muted-foreground',
        title: state.filePath
          ? undefined
          : 'Пока карта не записана в файл, автосохранение хранит копию в приложении.',
      };
  }
}

/** Autosave indicator in the lower-left corner of the canvas. */
export function SaveIndicator() {
  const saveStatus = useRoadmapStore((state) => state.saveStatus);
  const lastSavedAt = useRoadmapStore((state) => state.lastSavedAt);
  const filePath = useRoadmapStore((state) => state.filePath);
  const saveError = useRoadmapStore((state) => state.saveError);

  const {
    label,
    icon: Icon,
    tone,
    title,
  } = describeState({
    saveStatus,
    lastSavedAt,
    filePath,
    saveError,
  });

  return (
    <div
      data-testid="save-indicator"
      title={title}
      className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1 text-xs text-muted-foreground shadow-card backdrop-blur"
    >
      <Icon
        className={cn('size-3.5', tone, saveStatus === 'saving' && 'animate-spin')}
        aria-hidden
      />
      <span>{label}</span>
    </div>
  );
}

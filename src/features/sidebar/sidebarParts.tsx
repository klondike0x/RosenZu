import { ChevronDown, FileText, FolderOpen, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { MILESTONE_FILTERS, type MilestoneFilter } from './milestone-filter';

/** Search field of the sidebar: a magnifier inside an input, as in the reference panel. */
export function SidebarSearch({
  value,
  onChange,
}: {
  value: string;
  onChange(value: string): void;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Поиск по картам и этапам"
        aria-label="Поиск по картам и этапам"
        className="h-9 pl-8 text-[13px]"
      />
    </div>
  );
}

/**
 * Documents block. The application keeps one map in memory at a time, so the list shows the
 * open map as the active row and a single action that opens another file: a row for a map that
 * cannot be reopened without a file dialog would be a dead end.
 */
export function MapsBlock({ title, onOpenMap }: { title: string; onOpenMap(): void }) {
  return (
    <div className="space-y-0.5">
      <div className="relative flex items-center gap-2 rounded-md bg-secondary/50 px-2 py-1.5 text-[13px]">
        <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-primary" aria-hidden />
        <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      </div>
      <button
        type="button"
        onClick={onOpenMap}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
      >
        <FolderOpen className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Открыть другую карту…</span>
      </button>
    </div>
  );
}

/** Chevron of the milestones header: it sits right after the caption and folds the list. */
export function CollapseToggle({ expanded, onToggle }: { expanded: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={expanded ? 'Свернуть этапы' : 'Развернуть этапы'}
      className="grid size-5 place-items-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
    >
      <ChevronDown
        className={cn('size-3.5 transition-transform', !expanded && '-rotate-90')}
        aria-hidden
      />
    </button>
  );
}

/** Pills above the milestone list: all, active or done. */
export function MilestoneFilters({
  value,
  onChange,
}: {
  value: MilestoneFilter;
  onChange(value: MilestoneFilter): void;
}) {
  return (
    <div className="flex items-center gap-1 pb-1.5" role="group" aria-label="Фильтр этапов">
      {MILESTONE_FILTERS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
            value === option.value
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

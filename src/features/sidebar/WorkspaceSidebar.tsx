import { useMemo, useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import { Plus, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFileActions } from '@/app/use-file-actions';
import { computeMilestoneStats } from '@/features/file/progress';
import { pluralize } from '@/lib/format';
import { useRoadmapStore } from '@/store/roadmapStore';
import { MilestoneList } from './MilestoneList';
import { SidebarSection } from './SidebarSection';
import { CollapseToggle, MapsBlock, MilestoneFilters, SidebarSearch } from './sidebarParts';
import { filterMilestones, type MilestoneFilter } from './milestone-filter';

/**
 * Left panel of the workspace: search, the open map, the milestones of the map with filters and
 * task counters, and a footer with the map summary. It lives outside React Flow so it never
 * competes with panning, but it drives the canvas selection and fits the chosen milestone.
 */
export function WorkspaceSidebar({ onOpenHelp }: { onOpenHelp(): void }) {
  const doc = useRoadmapStore((state) => state.doc);
  const selection = useRoadmapStore((state) => state.selection);
  const setSelection = useRoadmapStore((state) => state.setSelection);
  const { fitView, getNodes } = useReactFlow();
  const { newMap, openMap } = useFileActions();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MilestoneFilter>('all');
  const [expanded, setExpanded] = useState(true);

  const statsById = useMemo(
    () => new Map(computeMilestoneStats(doc).map((entry) => [entry.milestoneId, entry])),
    [doc],
  );
  const flaggedIds = useMemo(
    () =>
      new Set(doc.tasks.filter((task) => task.priority === 'high').map((task) => task.milestoneId)),
    [doc.tasks],
  );
  const milestones = useMemo(() => filterMilestones(doc, query, filter), [doc, query, filter]);

  const hasFilters = query.trim().length > 0 || filter !== 'all';
  const milestoneCount = doc.milestones.length;
  const title = doc.title.trim() || 'Без названия';

  const focusMilestone = (id: string) => {
    setSelection({ kind: 'milestone', id });
    // Without a canvas node (for example in a unit test) there is nothing to frame.
    if (getNodes().some((node) => node.id === id)) {
      void fitView({ nodes: [{ id }], padding: 0.9, maxZoom: 1.1, duration: 360 });
    }
  };

  return (
    <aside
      aria-label="Карта и этапы"
      className="hidden w-[280px] shrink-0 flex-col border-r border-border bg-panel text-panel-foreground md:flex"
    >
      <div className="p-3 pb-1">
        <SidebarSearch value={query} onChange={setQuery} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        <SidebarSection
          title="Дорожные карты"
          action={
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-6 text-muted-foreground hover:text-foreground"
              onClick={() => {
                void newMap();
              }}
              aria-label="Новая карта"
            >
              <Plus />
            </Button>
          }
        >
          <MapsBlock
            title={title}
            onOpenMap={() => {
              void openMap();
            }}
          />
        </SidebarSection>

        <SidebarSection
          title="Этапы карты"
          count={milestoneCount}
          titleAction={
            <CollapseToggle expanded={expanded} onToggle={() => setExpanded(!expanded)} />
          }
        >
          {expanded ? (
            <>
              <MilestoneFilters value={filter} onChange={setFilter} />
              <MilestoneList
                milestones={milestones}
                statsById={statsById}
                flaggedIds={flaggedIds}
                selection={selection}
                totalCount={milestoneCount}
                hasFilters={hasFilters}
                onSelect={focusMilestone}
                onReset={() => {
                  setQuery('');
                  setFilter('all');
                }}
              />
            </>
          ) : null}
        </SidebarSection>
      </div>

      <footer className="flex items-center gap-2 border-t border-border px-3 py-2.5">
        <span
          className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary"
          aria-hidden
        >
          RZ
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium">{title}</p>
          <p className="text-[11px] text-muted-foreground">
            {milestoneCount} {pluralize(milestoneCount, ['этап', 'этапа', 'этапов'])}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onOpenHelp}
          aria-label="Настройки и горячие клавиши"
        >
          <Settings />
        </Button>
      </footer>
    </aside>
  );
}

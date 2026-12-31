import { useEffect, useRef, useState } from 'react';
import { useReactFlow, type XYPosition } from '@xyflow/react';
import { Copy, CopyPlus, ClipboardPaste, Trash2, Plus, Undo2, Redo2 } from 'lucide-react';
import type { Road } from './Board';
import type { Mark } from './marks';
import { tr } from './i18n';
import './release.css';
type Stage = Road['stages'][number];
type Task = Stage['tasks'][number];
type Clip =
  | { kind: 'stage'; item: Stage }
  | { kind: 'mark'; item: Mark }
  | { kind: 'task'; item: Task; owner?: string; stage: string };
function copyTask(t: Task): Task {
  return { ...t, id: crypto.randomUUID(), subtasks: t.subtasks?.map(copyTask) };
}
export function selectedObject(road: Road, [first, second]: string[]): Clip | undefined {
  if (first === 'mark') {
    const item = road.annotations?.find((m) => m.id === second);
    return item && { kind: 'mark', item };
  }
  const stage = road.stages.find((s) => s.id === first);
  if (!stage) return;
  if (!second) return { kind: 'stage', item: stage };
  const owner = stage.tasks.find((t) => t.subtasks?.some((c) => c.id === second));
  const item = (owner?.subtasks ?? stage.tasks).find((t) => t.id === second);
  if (item) return { kind: 'task', item, owner: owner?.id, stage: stage.id };
}
export function pasteObject(road: Road, clip: Clip, target?: Clip, point?: XYPosition) {
  const id = crypto.randomUUID();
  if (clip.kind === 'task') {
    const stage = road.stages.find(
      (s) =>
        s.id ===
        (target?.kind === 'stage'
          ? target.item.id
          : target?.kind === 'task'
            ? target.stage
            : clip.stage),
    );
    if (!stage) return;
    const item = copyTask(clip.item);
    const owner =
      clip.owner && stage.id === clip.stage
        ? stage.tasks.find(
            (t) => t.id === clip.owner && t.subtasks?.some((c) => c.id === clip.item.id),
          )
        : undefined;
    function insert(items: Task[]) {
      const copy = items.slice(),
        index = copy.findIndex((t) => t.id === clip.item.id);
      copy.splice(index === -1 ? items.length : index + 1, 0, item);
      return copy;
    }
    const tasks = owner
      ? stage.tasks.map((t) => (t === owner ? { ...t, subtasks: insert(t.subtasks!) } : t))
      : insert(stage.tasks);
    return {
      road: { ...road, stages: road.stages.map((s) => (s === stage ? { ...s, tasks } : s)) },
      selection: [stage.id, item.id],
    };
  }
  if (clip.kind === 'mark') {
    const marks = road.annotations ?? [];
    let pos = point ?? { x: clip.item.x + 40, y: clip.item.y + 40 };
    while (!point && marks.some((m) => m.x === pos.x && m.y === pos.y))
      pos = { x: pos.x + 40, y: pos.y + 40 };
    return {
      road: { ...road, annotations: [...marks, { ...clip.item, ...pos, id }] },
      selection: ['mark', id],
    };
  }
  const pos = point ?? {
    x: Math.max(0, ...road.stages.map((s) => s.x + (s.width ?? 510) + 110)),
    y: clip.item.y,
  };
  const stage = { ...clip.item, ...pos, id, tasks: clip.item.tasks.map(copyTask) };
  return { road: { ...road, stages: [...road.stages, stage] }, selection: [id] };
}
type Commands = {
  road: Road;
  selection: string[];
  select: (ids: string[]) => void;
  change: (r: Road) => void;
  remove: () => void;
  add: (pos: XYPosition) => void;
  undo?: () => void;
  redo?: () => void;
  disabled: boolean;
};
export function useObjectMenu({
  road,
  selection,
  select,
  change,
  remove,
  add,
  undo,
  redo,
  disabled,
}: Commands) {
  const clipboard = useRef<Clip>();
  const [menu, open] = useState<XYPosition>();
  const flow = useReactFlow();
  const selected = selectedObject(road, selection);
  const close = () => open(undefined);
  function copy() {
    if (selected) clipboard.current = selected;
    close();
  }
  function paste(clip = clipboard.current, point?: XYPosition) {
    if (!clip) return;
    const result = pasteObject(road, clip, selected, point);
    if (!result) return;
    change(result.road);
    select(result.selection);
    close();
    if (clip.kind !== 'task' && !point) {
      const pos =
        clip.kind === 'mark' ? result.road.annotations!.at(-1)! : result.road.stages.at(-1)!;
      void flow.setCenter(pos.x + 180, pos.y + 130, { zoom: flow.getZoom(), duration: 230 });
    }
  }
  function context(e: React.MouseEvent) {
    const el = e.target as HTMLElement;
    if (
      disabled ||
      !el.closest('.react-flow') ||
      el.closest('input,textarea,select,.react-flow__edge,.react-flow__panel,.mark-actions')
    )
      return;
    const node = el.closest<HTMLElement>('.react-flow__node');
    const id = node?.dataset.id;
    if (!id && !el.closest('.react-flow__pane')) return;
    e.preventDefault();
    select(
      id
        ? node?.classList.contains('react-flow__node-mark')
          ? ['mark', id]
          : [id, el.closest<HTMLElement>('[data-task]')?.dataset.task ?? '']
        : [],
    );
    open({ x: e.clientX, y: e.clientY });
  }
  useEffect(() => {
    function click(e: Event) {
      if (!(e.target as Element)?.closest?.('.object-menu')) close();
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        close();
        return;
      }
      if (
        disabled ||
        document.querySelector('[role=dialog]') ||
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey
      )
        return;
      if (
        e.code !== 'KeyD' &&
        (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]')
      )
        return;
      if (e.code === 'KeyC' && selected) {
        e.preventDefault();
        copy();
      }
      if (e.code === 'KeyV' && clipboard.current) {
        e.preventDefault();
        paste();
      }
      if (e.code === 'KeyD' && selected) {
        e.preventDefault();
        if (!e.repeat) paste(selected);
      }
    }
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', click, true);
    window.addEventListener('blur', close);
    window.addEventListener('wheel', close);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', click, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('wheel', close);
    };
  });
  const point = menu && flow.screenToFlowPosition(menu);
  const clip = clipboard.current;
  const canPaste =
    clip &&
    (clip.kind !== 'task' ||
      selected?.kind === 'stage' ||
      selected?.kind === 'task' ||
      road.stages.some((s) => s.id === clip.stage));
  const popup = menu && !disabled && (
    <div
      role="menu"
      className="board-menu object-menu"
      style={{ left: Math.min(menu.x, innerWidth - 230), top: Math.min(menu.y, innerHeight - 178) }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {selected ? (
        <>
          <button role="menuitem" onClick={copy}>
            <Copy />
            {tr('Копировать')}
            <kbd>Ctrl+C</kbd>
          </button>
          <button role="menuitem" onClick={() => paste(selected)}>
            <CopyPlus />
            {tr('Дублировать')}
            <kbd>Ctrl+D</kbd>
          </button>
        </>
      ) : (
        <button
          role="menuitem"
          onClick={() => {
            close();
            add(point!);
          }}
        >
          <Plus />
          {tr('Добавить этап')}
        </button>
      )}
      <button
        role="menuitem"
        disabled={!canPaste}
        onClick={() => paste(clip, selected ? undefined : point)}
      >
        <ClipboardPaste />
        {tr('Вставить')}
        <kbd>Ctrl+V</kbd>
      </button>
      {selected ? (
        <button
          role="menuitem"
          className="remove-map"
          onClick={() => {
            close();
            remove();
          }}
        >
          <Trash2 />
          {tr('Удалить')}
        </button>
      ) : (
        <>
          <button
            role="menuitem"
            disabled={!undo}
            onClick={() => {
              close();
              undo?.();
            }}
          >
            <Undo2 />
            {tr('Отменить')}
          </button>
          <button
            role="menuitem"
            disabled={!redo}
            onClick={() => {
              close();
              redo?.();
            }}
          >
            <Redo2 />
            {tr('Повторить')}
          </button>
        </>
      )}
    </div>
  );
  return { context, popup };
}

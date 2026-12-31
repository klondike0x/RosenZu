import { Extras } from './Extras';
import {
  say,
  align,
  arrange,
  makeTemplate,
  duplicateRoad,
  findTasks,
  matchStage,
  localDay,
} from './road-tools';
import { useDesktopClose, useLaunchScreen } from './desktop';
import { UpdatePanel } from './Updates';
import { useUpdates } from './useUpdates';
import { Download } from 'lucide-react';
import { Command, ChevronLeft, X as ExitIcon } from 'lucide-react';
import { ViewportPortal } from '@xyflow/react';
import { useObjectMenu } from './ObjectMenu';
import { tr, useLanguage, locale } from '@/i18n';
import {
  Background,
  useViewport,
  ReactFlow,
  ConnectionMode,
  useReactFlow,
  type Node,
  type NodeProps,
  MarkerType,
} from '@xyflow/react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react';
import {
  Trash2,
  Search,
  Settings,
  CalendarDays,
  Flag,
  GripVertical,
  CircleCheck,
  Maximize,
  Minus,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Layers,
  Plus,
  Undo2,
  Redo2,
  Map as MapIcon,
  X,
} from 'lucide-react';
import './board.css';
import { BoardMenus, SettingsPanel } from './BoardMenus';
import { Ports, RoutedEdge, WireEditor } from './Wires';
import { combine, wireId, type Wire, type Side, type Box } from './routes';
const edgeTypes = { routed: RoutedEdge };
import { Timeline, Overview } from './Navigation';
import { Tools, MarkNode } from './Tools';
import { tools, type Mark, markBounds, portInsets } from './marks';
import { useBoardPalette } from './board-theme';
import { useWheelZoom } from './useWheelZoom';
import { AgentPanel } from './AgentPanel';
import { useAgentSession } from './useAgentSession';
import { Backups } from './Backups';
import './palette.css';
import { Dialog, DialogTitle, DialogDescription, DialogContent } from './components/ui/dialog';

const id = () => crypto.randomUUID();
type Stage = {
  width?: number;
  deadline?: string;
  priority?: string;
  label?: string;
  id: string;
  title: string;
  description: string;
  x: number;
  y: number;
  tasks: Task[];
};
type FrameData = {
  today: string;
  selectedChild?: string;
  update: (s: Stage) => void;
  stage: Stage;
  index: number;
  active: boolean;
  choose: (task?: string) => void;
  addChild: (task: Task) => void;
  removeTask: (task: Task) => void;
  add: () => void;
  patch: (t: Task) => void;
};
function Frame({ data: d }: NodeProps<Node<FrameData>>) {
  // Keep the latest history callbacks without invalidating every other stage on each keystroke.
  const latest = useRef(d);
  useLayoutEffect(() => {
    latest.current = d;
  }, [d]);
  const actions = useMemo(
    () => ({
      choose: (id?: string) => latest.current.choose(id),
      patch: (t: Task) => latest.current.patch(t),
      add: () => latest.current.add(),
      update: (s: Stage) => latest.current.update(s),
      addChild: (t: Task) => latest.current.addChild(t),
      removeTask: (t: Task) => latest.current.removeTask(t),
    }),
    [],
  );
  return <FrameContent {...d} {...actions} />;
}
const FrameContent = memo(function FrameContent(d: FrameData) {
  useLanguage();
  const s = d.stage;
  const [width, resize] = useState<number>();
  const flow = useReactFlow();
  const start = useRef(0);
  const [fold, toggle] = useState(false);
  useEffect(() => {
    if (d.selectedChild) toggle(false);
  }, [d.selectedChild]);
  const done = completed(s);
  const state = stageState(s);
  return (
    <section
      style={{ width: width ?? s.width ?? 510 }}
      className={'frame ' + (d.active ? 'chosen' : '')}
      onClick={() => d.choose()}
    >
      <Ports />
      <div className="grip">
        <small>{s.label || tr('Этап ') + String(d.index + 1).padStart(2, '0')}</small>
        <span className={'pill ' + state}>
          {state === 'finished' && <CircleCheck size={12} />}
          {state === 'finished'
            ? tr('Готово')
            : state === 'started'
              ? tr('В работе')
              : tr('В плане')}
        </span>
        <button
          className="nodrag"
          title={fold ? tr('Развернуть') : tr('Свернуть')}
          onClick={(e) => {
            e.stopPropagation();
            toggle(!fold);
          }}
        >
          {fold ? <ChevronDown /> : <ChevronUp />}
        </button>
      </div>
      <h2 className={state}>
        <i />
        {s.title || tr('Без названия')}
      </h2>
      {!fold && <p>{s.description}</p>}
      <div className="meter" data-complete={state === 'finished'}>
        <div>
          <div style={{ width: (100 * done) / (s.tasks.length || 1) + '%' }} />
        </div>
        <Progress stage={s} />
      </div>
      {!fold && <TaskList {...d} />}
      {!fold && (
        <footer>
          {s.deadline && (
            <span data-late={s.deadline < d.today && state !== 'finished'}>
              <CalendarDays />
              {tr('до')}{' '}
              {new Date(s.deadline + 'T12:00:00').toLocaleDateString(locale(), {
                day: 'numeric',
                month: 'short',
              })}
            </span>
          )}
          {s.priority && (
            <span className={'rank rank-' + s.priority}>
              <Flag />
              {tr(s.priority)} {tr('приоритет')}
            </span>
          )}
          {!s.deadline && !s.priority && (
            <span>
              <CalendarDays />
              {tr('Указать срок и приоритет')}
            </span>
          )}
        </footer>
      )}
      <span
        className="corner nodrag"
        title={tr('Изменить ширину')}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            resize(
              Math.round(
                Math.min(
                  1100,
                  Math.max(300, (s.width ?? 510) + (e.clientX - start.current) / flow.getZoom()),
                ),
              ),
            );
        }}
        onPointerCancel={() => resize(undefined)}
        onPointerUp={() => {
          if (width) d.update({ ...s, width });
          resize(undefined);
        }}
      />
    </section>
  );
});
const types = { frame: Frame, mark: MarkNode };
export function Board() {
  useEffect(() => {
    function preventBrowserMenu(event: MouseEvent) {
      const target = event.target;
      if (
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement &&
          ['text', 'search', 'url', 'number', 'email', 'tel', 'password'].includes(target.type)) ||
        (target instanceof HTMLElement && target.isContentEditable)
      )
        return;
      // Keep propagation so canvas commands still receive the right-click.
      event.preventDefault();
    }
    document.addEventListener('contextmenu', preventBrowserMenu, true);
    return () => document.removeEventListener('contextmenu', preventBrowserMenu, true);
  }, []);
  return <Workspace />;
}
function stageState(s: Stage) {
  return s.tasks.length && completed(s) === s.tasks.length
    ? 'finished'
    : s.tasks.some((t) => t.status !== 'План')
      ? 'started'
      : 'planned';
}
function Zoom() {
  const { zoom } = useViewport();
  const flow = useReactFlow();
  return (
    <div className="dock">
      <button title={tr('Уменьшить')} onClick={() => void flow.zoomOut({ duration: 200 })}>
        <Minus />
      </button>
      <output aria-label={tr('Масштаб')}>{Math.round(zoom * 100)}%</output>
      <button title={tr('Увеличить')} onClick={() => void flow.zoomIn({ duration: 200 })}>
        <Plus />
      </button>
      <button title={tr('Вся карта')} onClick={() => void flow.fitView({ duration: 250 })}>
        <Maximize />
      </button>
    </div>
  );
}
function Canvas({
  frames,
  group,
  selectGroup,
  moveMany,
  run,
  clean,
  removeGroup,
  add,
  clear,
  marks,
  saveMarks,
  wires,
  saveWires,
  selectedWire,
  chooseWire,
  selectedMark,
  chooseMark,
  mini,
  timeline,
}: {
  timeline: boolean;
  wires: Wire[];
  saveWires: (w: Wire[]) => void;
  selectedWire?: string;
  chooseWire: (id: string) => void;
  marks: Mark[];
  selectedMark?: string;
  chooseMark: (id: string) => void;
  saveMarks: (m: Mark[]) => void;
  mini: boolean;
  frames: FrameData[];
  add: () => void;
  clear: () => void;
  group: string[];
  selectGroup: React.Dispatch<React.SetStateAction<string[]>>;
  moveMany: (pos: Record<string, { x: number; y: number }>) => void;
  run: (op: string) => void;
  clean: boolean;
  removeGroup: () => void;
}) {
  const main = useRef<HTMLElement>(null);
  useWheelZoom(main);
  const flow = useReactFlow();
  const finished = new Set(
    frames.filter((f) => stageState(f.stage) === 'finished').map((f) => f.stage.id),
  );
  const [resizing, preview] = useState<Mark>();
  const visibleMarks = marks.map((m) => (resizing?.id === m.id ? resizing : m));
  const [mode, setMode] = useState('1');
  useEffect(() => {
    if (clean) setMode('1');
  }, [clean]);
  const hand = mode === 'H';
  const [drag, dragTo] = useState<Record<string, { x: number; y: number }>>({});
  const [guides, guide] = useState<{ x?: number; y?: number }>({});
  const origins = useRef(new Map<string, { x: number; y: number }>());
  function dragPositions(n: { id: string; position: { x: number; y: number } }, free: boolean) {
    const list = flow.getNodes();
    const groupIds = group.includes(n.id) ? group : [n.id];
    const rects = list.map((node) => ({
      id: node.id,
      ...node.position,
      width: node.measured?.width ?? 0,
      height: node.measured?.height ?? 0,
    }));
    const box = rects.find((b) => b.id === n.id);
    const snap =
      !free && box
        ? align(
            { ...box, ...n.position },
            rects.filter((b) => !groupIds.includes(b.id)),
            6 / flow.getZoom(),
          )
        : { position: n.position, guides: {} };
    const from = origins.current.get(n.id) ?? n.position;
    const positions: Record<string, { x: number; y: number }> = {};
    for (const id of groupIds) {
      const start = origins.current.get(id) ?? from;
      positions[id] = {
        x: start.x + snap.position.x - from.x,
        y: start.y + snap.position.y - from.y,
      };
    }
    return { positions, guides: snap.guides };
  }
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const nodes = frames.map((data) => ({
    id: data.stage.id,
    measured: sizes[data.stage.id],
    type: 'frame',
    selected: group.includes(data.stage.id),
    position: drag[data.stage.id] ?? { x: data.stage.x, y: data.stage.y },
    data,
  }));
  const boxes: Box[] = nodes
    .filter((n) => n.measured)
    .map((n) => ({ id: n.id, ...n.position, ...n.measured }));
  for (const m of visibleMarks)
    if (['2', '3', '4'].includes(m.kind))
      boxes.push({
        id: m.id,
        ...markBounds(m),
        inset: portInsets(m),
        x: drag[m.id]?.x ?? m.x,
        y: drag[m.id]?.y ?? m.y,
      });
  const all = combine(
    nodes.map((n) => n.id),
    wires,
  );
  const current = all.find((w) => wireId(w) === selectedWire);
  function storeWire(w: Wire) {
    saveWires([...wires.filter((a) => wireId(a) !== wireId(w)), w]);
  }
  const geometry = JSON.stringify([all, boxes]);
  const edges = useMemo(() => {
    const [connections, bounds] = JSON.parse(geometry) as [Wire[], Box[]];
    return connections.map((w) => ({
      id: wireId(w),
      type: 'routed',
      selected: wireId(w) === selectedWire,
      source: w.source,
      target: w.target,
      sourceHandle: w.from,
      targetHandle: w.to,
      data: { wire: w, boxes: bounds },
      markerEnd: {
        type: MarkerType.Arrow,
        color: 'var(--wire-color, #e5dfee)',
        width: 16,
        height: 16,
        strokeWidth: 1.5,
      },
    }));
  }, [geometry, selectedWire]);
  return (
    <main ref={main}>
      <ReactFlow
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
        nodes={[
          ...nodes,
          ...visibleMarks.map((mark) => ({
            id: mark.id,
            type: 'mark',
            measured: sizes[mark.id],
            draggable: mode === '1',
            selected: group.includes(mark.id),
            position: drag[mark.id] ?? { x: mark.x, y: mark.y },
            data: {
              mark,
              preview,
              active: mode === '1' && mark.id === selectedMark,
              erase: mode === '0',
              remove: () => {
                saveMarks(marks.filter((a) => a.id !== mark.id));
                clear();
              },
              update: (next: Mark) => saveMarks(marks.map((a) => (a.id === mark.id ? next : a))),
            },
          })),
        ]}
        selectionKeyCode={mode === '1' ? 'Shift' : null}
        multiSelectionKeyCode={null}
        onSelectionStart={() => {
          clear();
          selectGroup([]);
        }}
        onNodesChange={(changes) => {
          const selected = changes.filter((c) => c.type === 'select');
          if (selected.length)
            selectGroup((old) => {
              const next = new Set(old);
              for (const c of selected) {
                if (c.selected) next.add(c.id);
                else next.delete(c.id);
              }
              return [...next];
            });
          const measured = changes.filter((c) => c.type === 'dimensions');
          if (measured.length)
            setSizes((old) => {
              const next = { ...old };
              for (const c of measured) if (c.dimensions) next[c.id] = c.dimensions;
              return next;
            });
        }}
        edges={edges}
        nodeTypes={types}
        nodesDraggable={!hand}
        className={hand ? 'hand' : mode === '6' ? 'show-ports' : ''}
        edgeTypes={edgeTypes}
        nodesConnectable={mode === '1' || mode === '6'}
        connectionLineStyle={{
          stroke: '#cab6ff',
          strokeWidth: 2,
          strokeDasharray: mode === '6' ? '9 6' : undefined,
        }}
        connectionMode={ConnectionMode.Loose}
        isValidConnection={(c) => c.source !== c.target}
        onConnect={(c) => {
          const key = wireId(c);
          const prev = all.find((w) => wireId(w) === key);
          storeWire({
            source: c.source,
            target: c.target,
            from: c.sourceHandle as Side,
            to: c.targetHandle as Side,
            dashed: mode === '6' || !!prev?.dashed,
            auto: prev?.auto,
          });
          setMode('1');
          chooseWire(key);
        }}
        onEdgeClick={(_, e) => {
          setMode('1');
          chooseWire(e.id);
        }}
        deleteKeyCode={null}
        onPaneClick={() => {
          selectGroup([]);
          clear();
        }}
        onNodeClick={(_, n) => {
          if (n.type === 'mark' && mode === '1') chooseMark(n.id);
        }}
        onNodeDragStart={() => {
          origins.current = new Map(flow.getNodes().map((n) => [n.id, n.position]));
        }}
        onNodeDrag={(event, n) => {
          const result = dragPositions(n, event.altKey);
          dragTo(result.positions);
          guide(result.guides);
        }}
        onNodeDragStop={(event, n) => {
          const result = dragPositions(n, event.altKey);
          dragTo({});
          guide({});
          moveMany(result.positions);
        }}

        zoomOnScroll={false}
        zoomOnPinch={false}
        minZoom={0.05}
        fitView
        fitViewOptions={{ maxZoom: 1 }}
      >
        <Background gap={22} color="var(--map-grid, #34283e)" />
        <ViewportPortal>
          {guides.x !== undefined && (
            <i
              className="snap-rule"
              style={{ left: guides.x, top: -100000, height: 200000, width: 1 / flow.getZoom() }}
            />
          )}
          {guides.y !== undefined && (
            <i
              className="snap-rule"
              style={{ top: guides.y, left: -100000, width: 200000, height: 1 / flow.getZoom() }}
            />
          )}
        </ViewportPortal>
        {!clean && <Zoom />}
        {mini && frames.length > 0 && <Overview finished={finished} />}
        {timeline && (
          <Timeline
            items={frames.map((f) => f.stage)}
            finished={finished}
            focus={(id) => {
              const stage = frames.find((f) => f.stage.id === id)?.stage;
              if (stage)
                void flow.setCenter(stage.x + (stage.width ?? 510) / 2, stage.y + 200, {
                  duration: 440,
                  zoom: 1,
                });
            }}
          />
        )}
      </ReactFlow>
      {group.length > 1 && !clean && (
        <div className="group-actions">
          {say('Выбрано', 'Selected')} · {group.length}
          <button onClick={removeGroup}>{tr('Удалить')}</button>
          <button onClick={() => selectGroup([])}>×</button>
        </div>
      )}
      {current && mode === '1' && (
        <WireEditor
          wire={current}
          save={storeWire}
          close={clear}
          remove={() => {
            if (current.auto) storeWire({ ...current, hidden: true });
            else saveWires(wires.filter((w) => wireId(w) !== selectedWire));
            clear();
          }}
        />
      )}
      {!nodes.length && !marks.length ? (
        <div className="welcome">
          <Layers size={38} />
          <h1>{tr('С чего начнём?')}</h1>
          <p>{tr('Разбейте путь к цели на этапы и задачи.')}</p>
          <button className="accent" onClick={add}>
            {tr('＋ Добавить этап')}
          </button>
          <div className="start-links">
            <button onClick={() => run('templates')}>{say('Шаблоны', 'Templates')}</button>
            <button onClick={() => run('demo')}>{say('Пример', 'Example')}</button>
            <button onClick={() => run('open')}>{tr('Открыть…')}</button>
          </div>
          <small>{tr('N · Новый этап · Ctrl + Z · Отменить')}</small>
        </div>
      ) : (
        <Tools
          mode={mode}
          setMode={(key) => {
            setMode(key);
            if (key !== '1') clear();
          }}
          add={add}
          insert={(m) => {
            saveMarks([...marks, m]);
            chooseMark(m.id);
          }}
        />
      )}
    </main>
  );
}
type Task = {
  subtasks?: Task[];
  id: string;
  title: string;
  status: string;
  note: string;
  url: string;
  date: string;
};
const statuses = ['План', 'В работе', 'Готово'];
function withChildren(parent: Task, subtasks: Task[]): Task {
  const status = !subtasks.length
    ? parent.status
    : subtasks.every((t) => t.status === 'Готово')
      ? 'Готово'
      : subtasks.every((t) => t.status === 'План')
        ? 'План'
        : 'В работе';
  return { ...parent, subtasks, status };
}
function setStatus(t: Task, status: string): Task {
  return { ...t, status, subtasks: t.subtasks?.map((child) => ({ ...child, status })) };
}
function TaskList(props: FrameData & { nested?: boolean }) {
  const { stage, choose, add, patch, update, nested, addChild } = props;
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const selectedParent = stage.tasks.find((t) =>
    t.subtasks?.some((c) => c.id === props.selectedChild),
  )?.id;
  useEffect(() => {
    if (selectedParent) setCollapsed((old) => old.filter((id) => id !== selectedParent));
  }, [selectedParent, props.selectedChild]);
  function toggle(id: string) {
    setCollapsed((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]));
  }

  return (
    <div className="task-list">
      {stage.tasks.map((t, i) => (
        <div key={t.id} className="task-group">
          <div
            data-task={t.id}
            className="ticket nodrag"
            onClick={(e) => e.stopPropagation()}
            data-status={t.status}
            data-late={!!t.date && t.date < props.today && t.status !== 'Готово'}
            title={tr(t.status)}
          >
            {!!t.subtasks?.length && (
              <button
                className="branch"
                aria-expanded={!collapsed.includes(t.id)}
                aria-label={tr('Подзадачи · ') + t.title}
                onClick={() => toggle(t.id)}
              >
                {collapsed.includes(t.id) ? (
                  <ChevronDown style={{ transform: 'rotate(-90deg)' }} />
                ) : (
                  <ChevronDown />
                )}
              </button>
            )}
            <span
              className="sort"
              title={tr('Переместить задачу')}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerUp={(e) => {
                const target = document
                  .elementFromPoint(e.clientX, e.clientY)
                  ?.closest<HTMLElement>('[data-task]');
                const to = stage.tasks.findIndex((a) => a.id === target?.dataset.task);
                if (to < 0 || to === i) return;
                const tasks = stage.tasks.slice();
                tasks.splice(i, 1);
                tasks.splice(to, 0, t);
                update({ ...stage, tasks });
              }}
            >
              <GripVertical size={12} />
            </span>
            <input
              aria-label={tr('Выполнено ') + t.title}
              type="checkbox"
              checked={t.status === 'Готово'}
              onChange={(e) => patch(setStatus(t, e.target.checked ? 'Готово' : 'План'))}
            />
            <button onClick={() => choose(t.id)}>
              {t.status === 'Готово' ? <s>{t.title}</s> : t.title || tr('Без названия')}
              <small>
                {[
                  t.status === 'В работе' && tr(t.status),
                  t.date && t.date < props.today && t.status !== 'Готово' ? '⚠ ' + t.date : t.date,
                  t.url && '↗',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </button>
            {!!t.subtasks?.length && (
              <button className="sub-count" onClick={() => toggle(t.id)}>
                {t.subtasks.filter((c) => c.status === 'Готово').length}/{t.subtasks.length}
              </button>
            )}
            {!nested && (
              <button
                className="append-child"
                title={tr('Добавить подзадачу')}
                aria-label={tr('Добавить подзадачу · ') + t.title}
                onClick={() => {
                  setCollapsed((old) => old.filter((x) => x !== t.id));
                  addChild(t);
                }}
              >
                <Plus />
              </button>
            )}
            <button
              className="delete-row"
              title={nested ? tr('Удалить подзадачу') : tr('Удалить задачу')}
              aria-label={(nested ? tr('Удалить подзадачу · ') : tr('Удалить задачу · ')) + t.title}
              onClick={() => props.removeTask(t)}
            >
              <Trash2 />
            </button>
          </div>
          {!!t.subtasks?.length && !collapsed.includes(t.id) && (
            <div className="children">
              <TaskList
                {...props}
                nested
                stage={{ ...stage, tasks: t.subtasks }}
                update={(next) => patch(withChildren(t, next.tasks))}
                add={() => addChild(t)}
              />
            </div>
          )}
        </div>
      ))}
      <button
        className="append-task nodrag"
        onClick={(e) => {
          e.stopPropagation();
          add();
        }}
      >
        {nested ? tr('＋ Добавить подзадачу') : tr('＋ Новая задача')}
      </button>
    </div>
  );
}
function EditorSlide({ children }: { children: React.ReactElement | undefined }) {
  const panel = useRef<HTMLDivElement>(null);
  const [retained, retain] = useState(children);
  useLayoutEffect(() => {
    const element = panel.current!;
    element.inert = !children && !!retained;
    if (children) {
      retain(children);
      return;
    }
    // Keep the last editor visible until the width transition finishes.
    const animations = element.getAnimations?.() ?? [];
    if (!animations.length) {
      retain(undefined);
      return;
    }
    let cancelled = false;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!cancelled) retain(undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [children, retained]);
  return (
    <div ref={panel} className="editor-slide" aria-hidden={!children}>
      {children ?? retained}
    </div>
  );
}
function Editor({
  parent,
  addChild,
  s,
  t,
  update,
  patch,
  reorder,
  index,
  count,
  close,
  remove,
}: {
  s: Stage;
  t?: Task;
  parent?: Task;
  addChild: (t: Task) => void;
  update: (s: Stage) => void;
  patch: (t: Task) => void;
  reorder: (i: number) => void;
  index: number;
  count: number;
  close: () => void;
  remove: () => void;
}) {
  return (
    <aside>
      <div className="line">
        <strong>{parent ? tr('Подзадача') : t ? tr('Задача') : tr('Этап')}</strong>
        <button onClick={close}>
          <X />
        </button>
      </div>
      <label>
        {tr('Название')}
        <input
          autoFocus={
            !!(t ?? s).title &&
            [tr('Новая задача'), tr('Новая подзадача'), tr('Новый этап')].includes((t ?? s).title)
          }
          onFocus={(e) => e.target.select()}
          value={(t ?? s).title}
          onChange={(e) =>
            t ? patch({ ...t, title: e.target.value }) : update({ ...s, title: e.target.value })
          }
        />
      </label>
      {t ? (
        <>
          <label>
            {tr('Статус')}
            <select
              disabled={!!t.subtasks?.length}
              value={t.status}
              onChange={(e) => patch(setStatus(t, e.target.value))}
            >
              {statuses.map((x) => (
                <option key={x} value={x}>
                  {tr(x)}
                </option>
              ))}
            </select>
          </label>
          {!!t.subtasks?.length && <small>{tr('Статус зависит от выполнения подзадач.')}</small>}
          {!parent && (
            <button className="add-child" onClick={() => addChild(t)}>
              {tr('＋ Добавить подзадачу')}
            </button>
          )}
          <label>
            {tr('Заметка')}
            <textarea value={t.note} onChange={(e) => patch({ ...t, note: e.target.value })} />
          </label>
          <label>
            {tr('Ссылка')}
            <input
              type="url"
              value={t.url}
              onChange={(e) => patch({ ...t, url: e.target.value })}
            />
          </label>
          <label>
            {tr('Дата')}
            <input
              type="date"
              value={t.date}
              onChange={(e) => patch({ ...t, date: e.target.value })}
            />
          </label>
        </>
      ) : (
        <>
          <label>
            {tr('Подпись этапа')}
            <input
              value={s.label ?? ''}
              onChange={(e) => update({ ...s, label: e.target.value })}
            />
          </label>
          <label>
            {tr('Срок этапа')}
            <input
              type="date"
              value={s.deadline ?? ''}
              onChange={(e) => update({ ...s, deadline: e.target.value })}
            />
          </label>
          <label>
            {tr('Приоритет')}
            <select
              value={s.priority ?? ''}
              onChange={(e) => update({ ...s, priority: e.target.value })}
            >
              <option value="">{tr('Не указан')}</option>
              {['Низкий', 'Средний', 'Высокий'].map((p) => (
                <option key={p} value={p}>
                  {tr(p)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr('Описание')}
            <textarea
              value={s.description}
              onChange={(e) => update({ ...s, description: e.target.value })}
            />
          </label>
          <label>
            {tr('Порядок')}
            <select value={index} onChange={(e) => reorder(Number(e.target.value))}>
              {Array.from({ length: count }, (_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <button className="danger" onClick={remove}>
        {parent
          ? tr('Удалить подзадачу')
          : t
            ? tr('Удалить задачу')
            : tr('Удалить этап с задачами')}
      </button>
    </aside>
  );
}
function completed(s: Stage) {
  return s.tasks.filter((t) => t.status === 'Готово').length;
}
function Progress({ stage: s }: { stage: Stage }) {
  return (
    <b>
      {completed(s)}/{s.tasks.length}
    </b>
  );
}
export type Road = {
  wires?: Wire[];
  annotations?: Mark[];
  id: string;
  title: string;
  stages: Stage[];
};
function completedStages(road: Road) {
  return road.stages.filter((s) => stageState(s) === 'finished').length;
}
function MapRing({ done, total }: { done: number; total: number }) {
  const ratio = total ? done / total : 0;
  return (
    <svg
      className="map-ring"
      viewBox="0 0 14 14"
      role="img"
      aria-label={tr('Завершено этапов: ') + done + tr(' из ') + total}
      fill="none"
      strokeWidth={2.2}
    >
      <circle cx="7" cy="7" r="5.6" stroke="#332c46" />
      {ratio > 0 && (
        <circle
          cx="7"
          cy="7"
          r="5.6"
          pathLength={1}
          strokeDasharray={ratio + ' 1'}
          transform="rotate(-90 7 7)"
          stroke={ratio === 1 ? '#52dfab' : '#9e94ff'}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
function ready(r: Road) {
  return (
    r.stages.length > 0 &&
    r.stages.every((s) => s.tasks.length > 0 && completed(s) === s.tasks.length)
  );
}
import { createHistory, pushHistory, undoHistory, redoHistory } from './store/history';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open, save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { renderRoadmapImage } from './features/export/render-image';
import { useConfirm } from './components/confirm/confirm-context';

// Local boundary for future adapters. Only SQLite is enabled.
const library = {
  load: (path: string) => invoke<Road[]>('library', { path, roads: null }),
  save: (path: string, roads: Road[], autosave = false) =>
    invoke('library', { path, roads, autosave }),
  restore: (id: number | null) =>
    invoke<{ path: string; roads: Road[]; missing?: boolean } | null>('restore_version', { id }),
};
const blank = (): Road => ({ id: id(), title: tr('Новая карта'), stages: [] });
const pluralRules = new Intl.PluralRules('ru');
function countLabel(n: number, forms: [string, string, string]) {
  if (locale() === 'en-US') return n + ' ' + tr(forms[n === 1 ? 0 : 2]);
  const form = pluralRules.select(n);
  return n + ' ' + forms[form === 'one' ? 0 : form === 'few' ? 1 : 2];
}
function Workspace() {
  useLanguage();
  const [history, set] = useState(() => createHistory([blank()]));
  const roads = history.present;
  const [current, pick] = useState(roads[0].id);
  const road = roads.find((r) => r.id === current) ?? roads[0];
  const [selection, select] = useState<string[]>([]);
  const stage = road.stages.find((s) => s.id === selection[0]);
  const parent = stage?.tasks.find((a) => a.subtasks?.some((c) => c.id === selection[1]));
  const task = (parent?.subtasks ?? stage?.tasks)?.find((t) => t.id === selection[1]);
  const flow = useReactFlow();
  const confirm = useConfirm();
  const [dialog, openPanel] = useState('');
  const agent = useAgentSession(road, dialog === 'agents');
  const [profile, rename] = useState(() => localStorage.getItem('localName') ?? '');
  const palette = useBoardPalette();
  const [timeline, setTimeline] = useState(() => localStorage.getItem('timeline') !== 'off');
  const [mini, setMini] = useState(() => localStorage.getItem('mini') !== 'off');
  const finished = completedStages(road);
  const [sidebar, show] = useState(true);
  const [path, file] = useState('');
  const [saved, mark] = useState(roads);
  const [busy, lock] = useState(false);
  const [error, report] = useState('');
  const [starting, start] = useState(isTauri);
  const [writing, saving] = useState(false);
  const [failed, fail] = useState<Road[]>();
  const [draft, setDraft] = useState(false);
  const pending = useRef(false);
  const dirty = roads !== saved;
  const updates = useUpdates(!starting, dirty || busy || writing || pending.current);
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    const refresh = () => setToday(localDay());
    const clock = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(clock);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const [focus, setFocus] = useState(false);
  const [slide, showSlide] = useState<number | null>(null);
  const [group, selectGroup] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const clean = focus || slide !== null;
  const originalView = useRef({ x: 0, y: 0, zoom: 1 });
  useEffect(() => {
    selectGroup([]);
    showSlide(null);
  }, [road.id]);
  useEffect(() => {
    if (slide === null) return;
    const target = road.stages[slide];
    if (!target) {
      showSlide(null);
      return;
    }
    const timer = setTimeout(
      () =>
        void flow.fitView({
          nodes: [{ id: target.id }],
          padding: 0.23,
          maxZoom: 1.35,
          duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 450,
        }),
      260,
    );
    return () => clearTimeout(timer);
  }, [slide, road.stages, flow]);
  function leave() {
    if (slide !== null) {
      showSlide(null);
      setTimeout(() => void flow.setViewport(originalView.current, { duration: 300 }), 260);
    } else setFocus(false);
  }
  function createMap(r: Road, replace = false) {
    const fresh =
      replace &&
      roads.length === 1 &&
      !road.stages.length &&
      !road.annotations?.length &&
      !path &&
      !draft &&
      !dirty;
    set(pushHistory(history, fresh ? [r] : [...roads, r]));
    pick(r.id);
    select([]);
    openPanel('');
  }
  async function toggleFull() {
    try {
      if (isTauri()) {
        const win = getCurrentWindow();
        const next = !(await win.isFullscreen());
        await win.setFullscreen(next);
        setFull(next);
      } else if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {
      report(String(e));
    }
  }
  function run(op: string) {
    if (busy || starting) return;
    openPanel('');
    if (['commands', 'templates', 'bin', 'recent', 'stats', 'settings'].includes(op)) {
      openPanel(op);
      return;
    }
    if (op === 'versions' && !isTauri()) {
      report(tr('Для работы с файлами запустите настольное приложение.'));
      return;
    }
    if (op === 'focus') {
      select([]);
      selectGroup([]);
      setFocus(!focus);
    } else if (op === 'full') void toggleFull();
    else if (op === 'play' && road.stages.length) {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      originalView.current = flow.getViewport();
      select([]);
      selectGroup([]);
      showSlide(0);
    } else if (op === 'add') add();
    else if (op === 'undo' || op === 'redo') set(op === 'undo' ? undoHistory : redoHistory);
    else if (op === 'map') createMap(blank());
    else if (op === 'demo') createMap(makeTemplate(0, true), true);
    else if (op.startsWith('template:')) createMap(makeTemplate(Number(op.slice(9))), true);
    else if (op.startsWith('go:')) {
      const found = road.stages.find((s) => s.id === op.slice(3));
      if (found) focusStage(found);
    } else if (op === 'layout') {
      select([]);
      selectGroup([]);
      change(arrange(road, (id) => flow.getNode(id)?.measured));
      setTimeout(() => void flow.fitView({ duration: 350, padding: 0.14 }), 280);
    } else void action(op);
  }
  async function removeGroup() {
    if (
      !group.length ||
      !(await confirm({
        title: say('Удалить выбранные объекты?', 'Delete selected objects?'),
        description: String(group.length) + ' · ' + tr('Удаление можно отменить через Ctrl+Z.'),
        confirmLabel: tr('Удалить'),
        destructive: true,
      }))
    )
      return;
    change({
      ...road,
      stages: road.stages.filter((s) => !group.includes(s.id)),
      annotations: road.annotations?.filter((m) => !group.includes(m.id)),
    });
    selectGroup([]);
    select([]);
  }

  const resetAgent = agent.reset;
  const install = useCallback(
    (data: Road[], p: string, active?: string) => {
      resetAgent();
      set(createHistory(data));
      pick(data.find((r) => r.id === active)?.id ?? data[0].id);
      mark(data);
      file(p);
      setDraft(!p);
      select([]);
      selectGroup([]);
      setFocus(false);
      fail(undefined);
    },
    [resetAgent],
  );
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    library
      .restore(null)
      .then((result) => {
        if (cancelled || !result?.roads.length) return;
        install(result.roads, result.path, localStorage.getItem('lastMap') ?? '');
        if (result.missing) report(tr('Исходный файл недоступен. Открыта локальная копия.'));
      })
      .catch((e) => {
        if (!cancelled) report(tr(String(e)));
      })
      .finally(() => {
        if (!cancelled) start(false);
      });
    return () => {
      cancelled = true;
    };
  }, [install]);
  useEffect(() => {
    if (!starting && isTauri()) localStorage.setItem('lastMap', road.id);
  }, [starting, road.id]);
  useEffect(() => {
    if (!isTauri() || starting || !dirty || busy || writing || failed === roads) return;
    const timer = setTimeout(() => {
      if (pending.current) return;
      pending.current = true;
      saving(true);
      const request = path ? library.save(path, roads, true) : invoke('save_draft', { roads });
      request
        .then(() => {
          mark(roads);
          setDraft(!path);
          fail(undefined);
        })
        .catch((e) => {
          fail(roads);
          report(tr(String(e)));
        })
        .finally(() => {
          pending.current = false;
          saving(false);
        });
    }, 1500);
    return () => clearTimeout(timer);
  }, [starting, dirty, busy, writing, failed, path, roads]);
  const change = (r: Road) => {
    if (r.wires?.length) {
      const ids = new Set([...r.stages, ...(r.annotations ?? [])].map((item) => item.id));
      r = { ...r, wires: r.wires.filter((w) => ids.has(w.source) && ids.has(w.target)) };
    }
    set(
      pushHistory(
        history,
        roads.map((a) => (a.id === r.id ? r : a)),
      ),
    );
  };
  const update = (s: Stage) =>
    change({ ...road, stages: road.stages.map((a) => (a.id === s.id ? s : a)) });
  const patch = (s: Stage, t: Task) =>
    update({
      ...s,
      tasks: s.tasks.map((a) =>
        a.id === t.id
          ? t
          : a.subtasks?.some((c) => c.id === t.id)
            ? withChildren(
                a,
                a.subtasks.map((c) => (c.id === t.id ? t : c)),
              )
            : a,
      ),
    });
  function addChild(s: Stage, t: Task) {
    const child = {
      id: id(),
      title: tr('Новая подзадача'),
      note: '',
      date: '',
      url: '',
      status: 'План',
    };
    patch(s, withChildren(t, [...(t.subtasks ?? []), child]));
    select([s.id, child.id]);
  }
  function focusStage(s: Stage) {
    select([s.id]);
    void flow.setCenter(s.x + (s.width ?? 510) / 2, s.y + 175, { zoom: 1, duration: 260 });
  }
  const add = () => addAt();
  function addAt(point?: { x: number; y: number }) {
    const s = {
      id: id(),
      title: tr('Новый этап'),
      description: '',
      tasks: [],
      x: Math.max(0, ...road.stages.map((a) => a.x + (a.width ?? 510) + 110)),
      y: 0,
      ...point,
    };
    change({ ...road, stages: [...road.stages, s] });
    focusStage(s);
  }
  async function removeTask(s: Stage, target: Task) {
    const owner = s.tasks.find((item) => item.subtasks?.includes(target));
    const kind = owner ? tr('подзадачу') : tr('задачу');
    const children = target.subtasks?.length ?? 0;
    if (
      !(await confirm({
        title: tr('Удалить ') + kind + ' «' + (target.title.trim() || tr('Без названия')) + '»?',
        description:
          (children
            ? tr('Вместе с задачей будут удалены все её подзадачи (') + children + '). '
            : '') + tr('Удаление можно отменить через Ctrl+Z.'),
        destructive: true,
        confirmLabel: tr('Удалить'),
      }))
    )
      return;
    if (owner)
      patch(
        s,
        withChildren(
          owner,
          owner.subtasks!.filter((c) => c !== target),
        ),
      );
    else update({ ...s, tasks: s.tasks.filter((item) => item !== target) });
    if (task === target || parent === target) select([]);
  }
  const frames = road.stages.map((s, index) => ({
    today,
    selectedChild: s === stage ? task?.id : undefined,
    stage: s,
    update,
    index,
    active: s === stage,
    choose: (t = '') => select([s.id, t]),
    patch: (t: Task) => patch(s, t),
    addChild: (t: Task) => addChild(s, t),
    removeTask: (t: Task) => removeTask(s, t),
    add: () => {
      const t = {
        id: id(),
        title: tr('Новая задача'),
        note: '',
        url: '',
        date: '',
        status: 'План',
      };
      update({ ...s, tasks: [...s.tasks, t] });
      select([s.id, t.id]);
    },
  }));
  async function deleteMap(target: Road) {
    if (busy) return;
    const tasks = target.stages.flatMap((s) => s.tasks);
    const children = tasks.reduce((sum, t) => sum + (t.subtasks?.length ?? 0), 0);
    const name = target.title.trim() || tr('Без названия');
    const sameName =
      roads.filter((r) => (r.title.trim() || tr('Без названия')) === name).length > 1;
    const position = sameName ? ' (№ ' + (roads.indexOf(target) + 1) + tr(' в библиотеке)') : '';
    const ok = await confirm({
      title: tr('Удалить карту «') + name + '»' + position + '?',
      description:
        (isTauri()
          ? say('Карта переместится в корзину. Этапов — ', 'The map will move to Trash. Stages: ')
          : tr('Будут удалены все данные этой карты. Этапов — ')) +
        target.stages.length +
        tr(', задач — ') +
        tasks.length +
        tr(', подзадач — ') +
        children +
        tr(', пометок — ') +
        (target.annotations?.length ?? 0) +
        '. ' +
        (roads.length === 1
          ? tr('Вместо неё появится пустая карта. ')
          : tr('Другие карты останутся без изменений. ')) +
        tr('До закрытия библиотеки удаление можно отменить через Ctrl+Z.'),
      confirmLabel: tr('Удалить карту'),
      destructive: true,
    });
    if (!ok) return;
    if (isTauri()) {
      lock(true);
      try {
        await invoke('map_bin', { op: 'put', road: target });
      } catch (e) {
        report(String(e));
        return;
      } finally {
        lock(false);
      }
    }
    const remaining = roads.filter((r) => r.id !== target.id);
    set(pushHistory(history, remaining.length ? remaining : [blank()]));
    if (target.id === road.id) select([]);
  }
  const discard = () =>
    !dirty ||
    confirm({
      title: tr('Закрыть без сохранения?'),
      description: tr('Изменения в библиотеке будут потеряны.'),
      confirmLabel: tr('Закрыть без сохранения'),
      destructive: true,
    });
  async function action(op: string) {
    if (busy || starting) return;
    if (pending.current) {
      report(
        say('Идёт сохранение. Повторите через секунду.', 'Saving changes. Try again in a moment.'),
      );
      return;
    }
    if (!isTauri()) {
      report(tr('Для работы с файлами запустите настольное приложение.'));
      return;
    }
    lock(true);
    report('');
    try {
      const filters = [{ name: tr('Библиотека карт'), extensions: ['sqlite'] }];
      if (op === 'versions') {
        openPanel('versions');
        return;
      }
      if (op.startsWith('recent:')) {
        if (!(await discard())) return;
        const recent = await invoke<{ path: string; roads: Road[] }>('open_recent', {
          id: Number(op.slice(7)),
        });
        install(recent.roads, recent.path);
      } else if (op === 'new') {
        if (!(await discard())) return;
        const data = [blank()];
        await invoke('save_draft', { roads: data });
        install(data, '');
      } else if (op === 'open') {
        if (!(await discard())) return;
        const p = await open({ filters, multiple: false });
        if (!p) return;
        const data = await library.load(p);
        if (!data.length) throw Error(tr('В файле нет карт'));
        install(data, p);
      } else if (op === 'png' || op === 'json') {
        const p = await save({
          defaultPath: tr('Карта.') + op,
          filters: [{ name: op.toUpperCase(), extensions: [op] }],
        });
        if (!p) return;
        if (!p.toLowerCase().endsWith('.' + op)) throw Error(tr('Проверьте расширение файла'));
        const bytes =
          op === 'json'
            ? new TextEncoder().encode(JSON.stringify(road, null, 2))
            : await renderRoadmapImage(flow.getNodes(), {
                format: 'png',
                background: palette.current[palette.current.theme],
                getBounds: (n) => flow.getNodesBounds(n),
              });
        await writeFile(p, bytes);
      } else {
        const p =
          op === 'save' && path
            ? path
            : await save({ filters, defaultPath: tr('Дорожные карты.sqlite') });
        if (p) {
          await library.save(p, roads, op === 'save' && p === path);
          file(p);
          setDraft(false);
          mark(roads);
        }
      }
    } catch (e) {
      report(tr(String(e)));
    } finally {
      lock(false);
    }
  }
  useLaunchScreen(!starting);
  useDesktopClose(
    async () => {
      if (busy || pending.current || updates.installing) {
        report(
          say(
            'Дождитесь завершения операции и повторите закрытие.',
            'Wait for the operation to finish, then close again.',
          ),
        );
        return;
      }
      lock(true);
      try {
        if (await discard()) await getCurrentWindow().destroy();
      } finally {
        lock(false);
      }
    },
    report,
    () => {
      // Hiding the workspace must not keep an unattended agent session open.
      agent.disconnect();
      if (dialog === 'agents' || dialog === 'settings') openPanel('');
    },
  );
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const ctrl = e.ctrlKey || e.metaKey;
      // WebView2 can deliver a virtual key without a physical code.
      const commandKey =
        ctrl && !e.altKey && (e.code === 'KeyK' || ['k', 'K', 'л', 'Л'].includes(e.key));
      if (commandKey || e.key === 'F5' || e.code === 'F5' || (ctrl && e.code === 'KeyR'))
        e.preventDefault();
      if (busy || dialog || document.querySelector('[role="dialog"],[role="menu"]')) return;
      if (e.code === 'F11' || e.key === 'F11') {
        e.preventDefault();
        if (!e.repeat) void toggleFull();
        return;
      }
      if (slide !== null) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === 'Escape') leave();
        if (['ArrowRight', 'PageDown', ' '].includes(e.key))
          showSlide(Math.min(road.stages.length - 1, slide + 1));
        if (['ArrowLeft', 'PageUp'].includes(e.key)) showSlide(Math.max(0, slide - 1));
        return;
      }
      if (commandKey && !e.repeat) {
        e.preventDefault();
        openPanel('commands');
        return;
      }
      if (e.code === 'F5' || e.key === 'F5' || (ctrl && e.code === 'Period')) {
        e.preventDefault();
        if (e.code === 'Period') run('focus');
        else if (road.stages.length) run('play');
        return;
      }
      if (e.key === 'Escape') {
        selectGroup([]);
        if (focus) setFocus(false);
        else if (full) void toggleFull();
      }
      if (ctrl && ['KeyS', 'KeyO'].includes(e.code)) {
        e.preventDefault();
        void action(e.code === 'KeyO' ? 'open' : 'save');
        return;
      }
      if (e.key === 'Escape') select([]);
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[role=dialog]')
      )
        return;
      if (e.key === 'Delete' && group.length > 1) {
        e.preventDefault();
        void removeGroup();
        return;
      }
      if (
        e.key === 'Delete' &&
        selection[0] === 'mark' &&
        road.annotations?.some((m) => m.id === selection[1])
      ) {
        e.preventDefault();
        change({ ...road, annotations: road.annotations.filter((m) => m.id !== selection[1]) });
        select([]);
        return;
      }
      if (ctrl && ['KeyZ', 'KeyY'].includes(e.code)) {
        e.preventDefault();
        set(e.shiftKey || e.code === 'KeyY' ? redoHistory : undoHistory);
      }
      if (e.code === 'F1') {
        e.preventDefault();
        openPanel('help');
      }
      if (!ctrl && e.code === 'KeyN' && !e.repeat) add();
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  async function removeSelected() {
    if (!stage) {
      if (selection[0] === 'mark') {
        change({ ...road, annotations: road.annotations?.filter((m) => m.id !== selection[1]) });
        select([]);
      }
      return;
    }

    if (task) return removeTask(stage, task);
    if (
      !(await confirm({
        title: tr('Удалить этап вместе с задачами?'),
        description: tr('Удаление можно отменить через Ctrl+Z.'),
        destructive: true,
        confirmLabel: tr('Удалить'),
      }))
    )
      return;
    change({ ...road, stages: road.stages.filter((s) => s !== stage) });
    select([]);
  }
  const { popup, context } = useObjectMenu({
    road,
    selection,
    select,
    change,
    remove: removeSelected,
    add: addAt,
    disabled: busy || starting || !!dialog || slide !== null,
    undo: history.past.length ? () => set(undoHistory) : undefined,
    redo: history.future.length ? () => set(redoHistory) : undefined,
  });
  if (starting) return <div className="desk">{tr('Обработка…')}</div>;
  return (
    <div
      className={
        'desk' +
        (sidebar && !clean ? '' : ' hidden-nav') +
        (clean ? ' clean' : '') +
        (slide !== null ? ' presenting' : '')
      }
    >
      {clean && (
        <div className="show-controls">
          {slide !== null && (
            <>
              <button
                title={say('Назад', 'Back')}
                disabled={!slide}
                onClick={() => showSlide(slide - 1)}
              >
                <ChevronLeft />
              </button>
              <span>
                {slide + 1} / {road.stages.length} · {road.stages[slide]?.title}
              </span>
              <button
                title={say('Далее', 'Next')}
                disabled={slide === road.stages.length - 1}
                onClick={() => showSlide(slide + 1)}
              >
                <ChevronRight />
              </button>
            </>
          )}
          <button title={say('Выйти', 'Exit') + ' · Esc'} onClick={leave}>
            <ExitIcon /> Esc
          </button>
        </div>
      )}
      <header
        ref={(element) => {
          if (element) element.inert = busy;
        }}
      >
        <button
          className="sidebar-toggle"
          title={sidebar ? tr('Свернуть боковую панель') : tr('Развернуть боковую панель')}
          aria-controls="roadmap-sidebar"
          aria-expanded={sidebar}
          onClick={() => show(!sidebar)}
        >
          {sidebar ? <PanelLeftClose aria-hidden="true" /> : <PanelLeftOpen aria-hidden="true" />}
        </button>
        <small className="crumb">
          {tr('Дорожные карты')} <ChevronRight size={10} />
        </small>
        <div className="map-title">
          <span aria-hidden="true">{road.title || tr('Без названия')}</span>
          <input
            placeholder={tr('Без названия')}
            title={road.title}
            aria-label={tr('Название карты')}
            size={1}
            value={road.title}
            onChange={(e) => change({ ...road, title: e.target.value })}
          />
        </div>
        <small className="summary">
          <MapRing done={finished} total={road.stages.length} />
          {finished} {tr('из')} {countLabel(road.stages.length, ['этапа', 'этапов', 'этапов'])}
        </small>
        <small title={path}>
          {writing
            ? tr('Сохранение…')
            : busy
              ? tr('Обработка…')
              : dirty
                ? tr('Есть изменения')
                : path
                  ? tr('Сохранено')
                  : draft
                    ? tr('Черновик сохранён')
                    : tr('Без файла')}
        </small>
        {(!!agent.port || agent.preview || agent.error) && (
          <div className="mcp-indicator">
            <button title={agent.error || agent.status} onClick={() => openPanel('agents')}>
              {agent.preview
                ? tr('План на проверку')
                : agent.port
                  ? 'MCP · ' + agent.port
                  : 'MCP !'}
            </button>
            {!!agent.port && (
              <button
                title={tr('Закрыть доступ')}
                aria-label={tr('Закрыть доступ')}
                onClick={agent.disconnect}
              >
                <ExitIcon size={13} />
              </button>
            )}
          </div>
        )}
        {updates.release && (
          <button
            className="update-ready"
            title={say('Доступно обновление', 'Update available') + ' · ' + updates.release.version}
            onClick={() => openPanel('updates')}
          >
            <Download />
          </button>
        )}
        <div className="history">
          <button
            title={tr('Отменить')}
            disabled={!history.past.length}
            onClick={() => set(undoHistory)}
          >
            <Undo2 />
          </button>
          <button
            title={tr('Повторить')}
            disabled={!history.future.length}
            onClick={() => set(redoHistory)}
          >
            <Redo2 />
          </button>
        </div>
        <button
          className="command-key"
          title={say('Команды', 'Commands') + ' (Ctrl + K)'}
          onClick={() => run('commands')}
        >
          <Command aria-hidden="true" />
        </button>
        <BoardMenus
          busy={busy || writing}
          empty={!frames.length}
          action={run}
          remove={() => void deleteMap(road)}
          help={() => openPanel('help')}
        />
      </header>
      <Dialog
        open={!!dialog}
        onOpenChange={() => {
          if (!updates.installing) openPanel('');
        }}
      >
        <DialogContent
          className={
            dialog === 'help'
              ? 'max-h-[85vh] overflow-auto'
              : dialog === 'agents'
                ? 'board-settings agent-dialog'
                : 'board-settings'
          }
          onOpenAutoFocus={(e) => {
            if (dialog === 'settings') {
              e.preventDefault();
              (e.currentTarget as HTMLElement).focus();
            }
          }}
        >
          {dialog === 'updates' ? (
            <UpdatePanel model={updates} back={() => openPanel('settings')} />
          ) : ['commands', 'templates', 'bin', 'recent', 'stats'].includes(dialog) ? (
            <Extras
              key={dialog}
              panel={dialog}
              road={road}
              run={run}
              restore={(r) => createMap(duplicateRoad(r))}
            />
          ) : dialog === 'versions' ? (
            <Backups
              restore={async (id) => {
                openPanel('');
                lock(true);
                try {
                  if (!(await discard())) return;
                  const restored = await library.restore(id);
                  if (!restored) throw Error(tr('Копия больше недоступна'));
                  await invoke('save_draft', { roads: restored.roads });
                  install(restored.roads, '');
                } catch (e) {
                  report(tr(String(e)));
                } finally {
                  lock(false);
                }
              }}
            />
          ) : dialog === 'help' ? (
            <>
              <DialogTitle>{tr('Сочетания клавиш')}</DialogTitle>
              <DialogDescription>
                {tr('Команды холста работают вне полей ввода.')}
              </DialogDescription>
              <div className="keys">
                {[
                  ...tools,
                  ['Ctrl + K', say('Команды', 'Commands')],
                  ['Shift + ↖', say('Выделить рамкой', 'Box selection')],
                  ['Alt', say('Перетаскивать без привязки', 'Drag without snapping')],
                  ['Ctrl + .', say('Режим фокуса', 'Focus mode')],
                  ['F5', say('Презентация', 'Present')],
                  ['F11', say('Полный экран', 'Full screen')],
                  ['Delete', tr('Удалить выбранную фигуру или пометку')],
                  ['N', tr('Новый этап')],
                  ['Ctrl + C / V', tr('Копировать / вставить')],
                  ['Ctrl + D', tr('Дублировать')],
                  ['Ctrl + Z / Y', tr('Отменить / повторить')],
                  ['Ctrl + O / S', tr('Открыть / сохранить')],
                  ['Esc', tr('Выйти из инструмента')],
                  ['F1', tr('Справка')],
                ].map(([key, title]) => (
                  <div key={String(key)}>
                    {tr(String(title))}
                    <kbd>{String(key)}</kbd>
                  </div>
                ))}
              </div>
            </>
          ) : dialog === 'settings' ? (
            <SettingsPanel
              updates={() => openPanel('updates')}
              available={updates.release?.version}
              agents={() => openPanel('agents')}
              agentStatus={agent.status}
              {...{ profile, rename, mini, setMini, timeline, setTimeline, palette }}
            />
          ) : dialog === 'agents' ? (
            <AgentPanel
              road={road}
              session={agent}
              back={() => openPanel('settings')}
              apply={(next) => {
                agent.reset();
                change(next);
                select([]);
                openPanel('');
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => void flow.fitView({ duration: 350, padding: 0.14 })),
                );
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      {error && (
        <button className="error" onClick={() => report('')}>
          {error} ×
        </button>
      )}
      {popup}
      <div
        id="roadmap-sidebar"
        aria-hidden={!sidebar || clean}
        ref={(el) => {
          if (el) el.inert = !sidebar || clean || busy;
        }}
      >
        <Library
          roads={roads}
          removeMap={deleteMap}
          current={road.id}
          choose={(r, s, taskId) => {
            pick(r.id);
            select([]);
            if (s)
              setTimeout(() => {
                focusStage(s);
                if (taskId) select([s.id, taskId]);
              }, 80);
          }}
          create={() => {
            const r = blank();
            set(pushHistory(history, [...roads, r]));
            pick(r.id);
            select([]);
          }}
        />
        <button className="profile" title={tr('Настройки')} onClick={() => openPanel('settings')}>
          <span>
            {profile || tr('Мой профиль')}
            <small>{countLabel(roads.length, ['карта', 'карты', 'карт'])}</small>
          </span>
          <Settings />
        </button>
      </div>
      <div
        className="body"
        onContextMenu={context}
        ref={(element) => {
          if (element) element.inert = busy || slide !== null;
        }}
      >
        <Canvas
          mini={mini && !clean}
          timeline={timeline && !clean}
          wires={road.wires ?? []}
          saveWires={(wires) => change({ ...road, wires })}
          selectedWire={selection[0] === 'wire' ? selection[1] : undefined}
          chooseWire={(key) => select(['wire', key])}
          marks={road.annotations ?? []}
          selectedMark={selection[0] === 'mark' ? selection[1] : undefined}
          chooseMark={(id) => select(['mark', id])}
          saveMarks={(annotations) => change({ ...road, annotations })}
          key={road.id}
          frames={frames}
          add={add}
          clear={() => select([])}
          {...{ group, selectGroup, run, clean, removeGroup }}
          moveMany={(pos) =>
            change({
              ...road,
              stages: road.stages.map((s) => (pos[s.id] ? { ...s, ...pos[s.id] } : s)),
              annotations: road.annotations?.map((m) => (pos[m.id] ? { ...m, ...pos[m.id] } : m)),
            })
          }
        />
        <EditorSlide>
          {stage && (
            <Editor
              key={task?.id ?? stage.id}
              s={stage}
              t={task}
              parent={parent}
              addChild={(t) => addChild(stage, t)}
              patch={(t) => patch(stage, t)}
              update={update}
              close={() => select([])}
              count={frames.length}
              index={road.stages.indexOf(stage)}
              reorder={(i) => {
                const stages = road.stages.filter((s) => s !== stage);
                stages.splice(i, 0, stage);
                change({ ...road, stages });
              }}
              remove={removeSelected}
            />
          )}
        </EditorSlide>
      </div>
    </div>
  );
}
function matches(r: Road, q: string, filter: string) {
  return (
    (filter === 'Все' || ready(r) === (filter === 'Готовые')) &&
    (r.title.toLowerCase().includes(q.trim().toLowerCase()) ||
      r.stages.some((s) => matchStage(s, q)))
  );
}
function Library({
  removeMap,
  roads,
  current,
  choose,
  create,
}: {
  removeMap: (r: Road) => void;
  roads: Road[];
  current: string;
  choose: (r: Road, s?: Stage, taskId?: string) => void;
  create: () => void;
}) {
  const [q, query] = useState('');
  const [filter, apply] = useState('Все');
  const [expanded, setExpanded] = useState(() => localStorage.getItem('stageList') !== 'off');
  const list = roads.filter((r) => matches(r, q, expanded ? filter : 'Все'));
  return (
    <nav>
      <div className="line">
        <strong>{tr('Дорожные карты')}</strong>
        <button
          title={tr('Добавить карту')}
          onClick={() => {
            query('');
            apply('Все');
            create();
          }}
        >
          <Plus />
        </button>
      </div>
      <div className="library-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label={say('Поиск по картам, этапам и задачам', 'Search roadmaps, stages and tasks')}
          placeholder={say('Карты, этапы, задачи…', 'Maps, stages, tasks…')}
          value={q}
          onChange={(e) => query(e.target.value)}
        />
      </div>
      {!list.length && <p>{tr('Нет подходящих карт')}</p>}
      {list.map((r) => (
        <div className="map-entry" key={r.id}>
          <button
            className="row map-row"
            aria-current={current === r.id ? 'page' : undefined}
            title={r.title || tr('Без названия')}
            onClick={() => choose(r)}
          >
            <MapIcon className="map-symbol" strokeWidth={1.6} aria-hidden="true" />
            <span>{r.title || tr('Без названия')}</span>
            <MapRing done={completedStages(r)} total={r.stages.length} />
          </button>
          <button
            className="trash"
            title={tr('Удалить карту')}
            aria-label={tr('Удалить карту «') + (r.title || tr('Без названия')) + '»'}
            onClick={() => removeMap(r)}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <button
        className="caption stage-toggle"
        aria-expanded={expanded}
        aria-controls="stage-list"
        onClick={() => {
          setExpanded(!expanded);
          localStorage.setItem('stageList', expanded ? 'off' : 'on');
        }}
      >
        {tr('Этапы карты')} <ChevronRight aria-hidden="true" />
      </button>
      <div id="stage-list" className="stage-fold" aria-hidden={!expanded}>
        <div>
          <div className="tabs">
            {['Все', 'Активные', 'Готовые'].map((f) => (
              <button
                key={tr(f)}
                tabIndex={expanded ? 0 : -1}
                className={f === filter ? 'on' : ''}
                onClick={() => apply(f)}
              >
                {tr(f)}
              </button>
            ))}
          </div>
          {list.map(
            (r) =>
              (r.id === current || q.trim()) &&
              r.stages
                .filter((s) => matchStage(s, q))
                .map((s) => (
                  <div key={r.id + ':' + s.id}>
                    <button
                      className={'row sub ' + stageState(s)}
                      tabIndex={expanded ? 0 : -1}
                      title={s.title}
                      key={r.id + ':' + s.id}
                      onClick={() => choose(r, s)}
                    >
                      <i />
                      <span>{s.title || tr('Без названия')}</span>
                      {s.priority && (
                        <span
                          className={'stage-flag rank-' + s.priority}
                          title={tr(s.priority) + tr(' приоритет')}
                        >
                          <Flag aria-label={tr(s.priority) + tr(' приоритет')} role="img" />
                        </span>
                      )}
                      <Progress stage={s} />
                    </button>
                    {findTasks(s, q).map((t) => (
                      <button
                        tabIndex={expanded ? 0 : -1}
                        className="task-hit"
                        key={t.id}
                        title={t.note}
                        onClick={() => choose(r, s, t.id)}
                      >
                        ↳ {t.title}
                      </button>
                    ))}
                  </div>
                )),
          )}
        </div>
      </div>
    </nav>
  );
}

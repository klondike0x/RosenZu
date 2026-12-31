import { tr } from '@/i18n';
import { ColorPicker } from './ColorPicker';
import { useEffect, useRef, useState } from 'react';
import { Type, Trash2, RotateCw, ArrowLeftRight, Minus } from 'lucide-react';
import {
  useReactFlow,
  useStore,
  ViewportPortal,
  NodeToolbar,
  type Node,
  type NodeProps,
  type XYPosition,
} from '@xyflow/react';
import { Ports } from './Wires';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './components/ui/dialog';

import {
  tools,
  type Mark,
  markBounds,
  portInsets,
  ends,
  rotateMark,
  resizeMark,
  redirect,
  draw,
} from './marks';
type Props = {
  mark: Mark;
  active: boolean;
  preview: (m?: Mark) => void;
  erase: boolean;
  remove: () => void;
  update: (next: Mark) => void;
};
function labelable(kind: string) {
  return ['2', '3', '4'].includes(kind);
}
function Caption({ mark }: { mark: Mark }) {
  const { w, h, kind, label } = mark;
  if (!label || !labelable(kind)) return null;
  const ratio = kind === '3' ? 0.59 : kind === '4' ? 0.76 : 0.9;
  const size = Math.min(
    25,
    h * (kind === '3' ? 0.32 : 0.54),
    (w * ratio) / (Math.max(1, Array.from(label).length) * 0.54),
  );
  return (
    <text
      className="shape-caption"
      x={w / 2}
      y={h / 2}
      textAnchor="middle"
      dominantBaseline="central"
      fill="#fff3dc"
      stroke="none"
      style={{ fontSize: size }}
    >
      {label}
    </text>
  );
}
function Shape({ mark: m, remove }: { mark: Mark; remove?: () => void }) {
  const { w, h, kind, content } = m;
  return (
    <div
      className="shape"
      style={{
        width: kind === '8' ? 'max-content' : w,
        height: h,
        cursor: remove ? 'crosshair' : undefined,
      }}
      onClick={remove}
    >
      {kind === '8' ? (
        <span className="ink">{content}</span>
      ) : kind === '9' ? (
        /^data:image\/(png|jpeg|webp);base64,/.test(content) && (
          <img draggable={false} src={content} alt={tr('Иллюстрация')} />
        )
      ) : (
        <svg
          width={w}
          height={h}
          style={{ overflow: 'visible' }}
          stroke={m.stroke ?? defaultStroke(kind)}
          strokeDasharray={m.dashed ? '9 7' : undefined}
          strokeWidth={m.weight ?? 2.5}
          fill={m.fill ?? defaultFill(kind)}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {kind === '2' ? (
            <rect width={w} height={h} rx={8} />
          ) : kind === '3' ? (
            <polygon points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`} />
          ) : kind === '4' ? (
            <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} />
          ) : kind === '5' ? (
            <>
              <polyline points={content.split(' ').slice(0, 2).join(' ')} fill="none" />
              <polyline
                points={content.split(' ').slice(2).join(' ')}
                strokeDasharray="none"
                fill="none"
              />
            </>
          ) : (
            <polyline points={content} fill="none" />
          )}
          <Caption mark={m} />
        </svg>
      )}
    </div>
  );
}
const defaultStroke = (kind: string) => (kind === '3' ? '#e7ab62' : '#bb9afc');
const defaultFill = (kind: string) => (kind === '3' ? '#392720' : '#211933');
export function MarkNode({ data }: NodeProps<Node<Props>>) {
  const { mark, active, erase, remove, update } = data;
  const scale = useStore((state) => (active ? 1 / state.transform[2] : 1));
  const flow = useReactFlow();
  const origin = useRef<{ x: number; y: number; mark: Mark }>();
  const resizable = labelable(mark.kind);
  const arrow = mark.kind === '5';
  const bounds = markBounds(mark);
  function resize(e: React.PointerEvent, corner: string) {
    const start = origin.current;
    if (!start) return;
    const m = start.mark;
    const dx = (e.clientX - start.x) / flow.getZoom(),
      dy = (e.clientY - start.y) / flow.getZoom();
    if (arrow) {
      const pts = ends(m),
        i = Number(corner);
      pts[i] = { x: pts[i].x + dx, y: pts[i].y + dy };
      return redirect(m, pts);
    }
    if (corner === 'rotate') {
      const box = markBounds(m);
      const center = flow.flowToScreenPosition({ x: m.x + box.width / 2, y: m.y + box.height / 2 });
      const angle = (x: number, y: number) => Math.atan2(y - center.y, x - center.x);
      const degrees =
        (m.rotation ?? 0) +
        ((angle(e.clientX, e.clientY) - angle(start.x, start.y)) * 180) / Math.PI;
      const step = e.shiftKey ? 15 : 1;
      return rotateMark(m, Math.round(degrees / step) * step);
    }
    return resizeMark(m, corner, dx, dy);
  }
  const [draft, edit] = useState<string | null>(null);
  const isText = mark.kind === '8';
  const canEdit = isText || labelable(mark.kind);
  const start = () => edit(isText ? mark.content : (mark.label ?? ''));
  const title = labelable(mark.kind) ? tr('Удалить фигуру') : tr('Удалить пометку');
  return (
    <>
      <div
        style={resizable ? { ...bounds, position: 'relative' } : undefined}
        onDoubleClick={(e) => {
          if (!erase && canEdit) {
            e.stopPropagation();
            start();
          }
        }}
        title={canEdit && !erase ? tr('Двойной щелчок — изменить подпись') : undefined}
      >
        <div
          style={
            resizable
              ? {
                  position: 'absolute',
                  width: mark.w,
                  height: mark.h,
                  left: (bounds.width - mark.w) / 2,
                  top: (bounds.height - mark.h) / 2,
                  transform: 'rotate(' + (mark.rotation ?? 0) + 'deg)',
                }
              : undefined
          }
        >
          <Shape mark={mark} remove={erase ? remove : undefined} />
          {active && (resizable || arrow) && (
            <div
              className={arrow ? 'arrow-bounds' : 'shape-bounds'}
              style={{ '--handle-scale': scale } as React.CSSProperties}
            >
              {(arrow ? ['0', '1'] : ['nw', 'ne', 'sw', 'se', 'rotate']).map((c) => (
                <span
                  key={c}
                  className={'nodrag nopan resize-dot ' + c}
                  style={
                    arrow
                      ? {
                          left: ends(mark)[Number(c)].x - mark.x,
                          top: ends(mark)[Number(c)].y - mark.y,
                        }
                      : undefined
                  }
                  title={
                    arrow
                      ? c === '0'
                        ? tr('Начало стрелки')
                        : tr('Конец стрелки')
                      : c === 'rotate'
                        ? tr('Повернуть · Shift — шаг 15°')
                        : tr('Изменить размер')
                  }
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    origin.current = { x: e.clientX, y: e.clientY, mark };
                  }}
                  onPointerMove={(e) => {
                    const m = resize(e, c);
                    if (m) data.preview(m);
                  }}
                  onPointerUp={(e) => {
                    const m = resize(e, c);
                    origin.current = undefined;
                    data.preview();
                    if (m) update(m);
                  }}
                  onPointerCancel={() => {
                    origin.current = undefined;
                    data.preview();
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      {resizable && <Ports inset={portInsets(mark)} />}
      {active && (
        <NodeToolbar isVisible offset={18} className="mark-actions nodrag nopan">
          {(resizable || arrow) && (
            <>
              <ColorPicker
                title={tr('Цвет линии')}
                value={mark.stroke ?? defaultStroke(mark.kind)}
                commit={(stroke) => update({ ...mark, stroke })}
              />
              {resizable && (
                <ColorPicker
                  title={tr('Заливка')}
                  value={mark.fill ?? defaultFill(mark.kind)}
                  commit={(fill) => update({ ...mark, fill })}
                />
              )}
              <select
                aria-label={tr('Толщина линии')}
                title={tr('Толщина линии')}
                value={mark.weight ?? 2.5}
                onChange={(e) => update({ ...mark, weight: Number(e.target.value) })}
              >
                {[1, 2.5, 4, 6].map((w) => (
                  <option key={w} value={w}>
                    {w} px
                  </option>
                ))}
              </select>
              <button
                title={tr('Пунктир')}
                aria-pressed={!!mark.dashed}
                onClick={() => update({ ...mark, dashed: !mark.dashed })}
              >
                <Minus strokeDasharray="4 4" />
              </button>
              {arrow ? (
                <button
                  title={tr('Развернуть стрелку')}
                  onClick={() => update(redirect(mark, ends(mark).reverse()))}
                >
                  <ArrowLeftRight />
                </button>
              ) : (
                <button
                  title={tr('Повернуть на 90°')}
                  onClick={() => update(rotateMark(mark, (mark.rotation ?? 0) + 90))}
                >
                  <RotateCw />
                  {mark.rotation ?? 0}°
                </button>
              )}
            </>
          )}
          {canEdit && (
            <button onClick={start}>
              <Type />
              {isText
                ? tr('Изменить текст')
                : mark.label
                  ? tr('Изменить подпись')
                  : tr('Подписать')}
            </button>
          )}
          <button title={title + ' (Delete)'} aria-label={title} onClick={remove}>
            <Trash2 />
            {tr('Удалить')}
          </button>
        </NodeToolbar>
      )}
      <Dialog
        open={draft !== null}
        onOpenChange={(open) => {
          if (!open) edit(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{isText ? tr('Текст пометки') : tr('Подпись внутри фигуры')}</DialogTitle>
          <DialogDescription>
            {isText
              ? tr('Введите текст на карте.')
              : tr('Оставьте поле пустым, чтобы убрать подпись.')}
          </DialogDescription>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = draft?.trim() ?? '';
              if (isText && !value) return;
              update(isText ? { ...mark, content: value } : { ...mark, label: value });
              edit(null);
            }}
          >
            <input
              className="ink ink-input"
              aria-label={tr('Подпись')}
              placeholder={isText ? tr('Текст') : tr('Например, Готово к запуску?')}
              autoFocus
              onFocus={(e) => e.target.select()}
              value={draft ?? ''}
              maxLength={isText ? 120 : 60}
              onChange={(e) => edit(e.target.value)}
            />
            <div className="flex justify-end gap-3 mt-4">
              <button type="button" onClick={() => edit(null)}>
                {tr('Отмена')}
              </button>
              <button
                type="submit"
                className="bg-primary text-primary-foreground rounded-md px-4 py-2"
              >
                {tr('Сохранить')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function Tools({
  mode,
  setMode,
  add,
  insert,
}: {
  mode: string;
  setMode: (key: string) => void;
  add: () => void;
  insert: (m: Mark) => void;
}) {
  const flow = useReactFlow();
  const path = useRef<XYPosition[]>([]);
  const [draft, preview] = useState<Mark>();
  const [label, text] = useState('');
  const image = useRef<HTMLInputElement>(null);
  const [error, warn] = useState('');
  function commit(m: Mark) {
    insert({ ...m, id: crypto.randomUUID() });
    preview(undefined);
    setMode('1');
  }
  function pick(key: string) {
    preview(undefined);
    text('');
    warn('');
    setMode(key === 'S' ? '1' : key);
    if (key === 'S') add();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.repeat ||
        document.querySelector('[role=dialog],[role=menu]') ||
        (e.target instanceof HTMLElement && e.target.closest('input,textarea,select'))
      )
        return;
      const k = e.code.replace(/^Key|^Digit/, '');
      if (k === 'Escape') pick('1');
      else if (tools.some(([code]) => code === k)) {
        e.preventDefault();
        pick(k);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  function point(e: { clientX: number; clientY: number }) {
    return flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
  }
  return (
    <>
      <div className="floating">
        {tools.map(([key, name, Icon]) => (
          <button
            key={key}
            className={mode === key ? 'on' : ''}
            aria-label={tr(name)}
            title={tr(name) + ' (' + key + ')'}
            onClick={() => pick(key)}
          >
            <Icon strokeDasharray={key === '6' ? '3 2' : undefined} />
            <kbd>{key}</kbd>
          </button>
        ))}
      </div>
      {!['1', 'H', '0', '6'].includes(mode) && (
        <div
          className="drawing"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            path.current = [point(e)];
            if (mode === '9') image.current?.click();
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || ['8', '9'].includes(mode))
              return;
            path.current.push(point(e));
            preview(draw(mode, path.current));
          }}
          onPointerUp={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || mode === '9') return;
            const shape = draw(mode, [...path.current, point(e)]);
            if (mode === '8') preview(shape);
            else if (shape.w > 8 || shape.h > 8) commit(shape);
            else preview(undefined);
          }}
          onPointerCancel={() => preview(undefined)}
        />
      )}
      {draft && mode !== '8' && (
        <ViewportPortal>
          <div style={{ position: 'absolute', left: draft.x, top: draft.y, pointerEvents: 'none' }}>
            <Shape mark={draft} />
          </div>
        </ViewportPortal>
      )}
      <Dialog open={!!draft && mode === '8'} onOpenChange={() => pick('1')}>
        <DialogContent>
          <DialogTitle>{tr('Подпись на карте')}</DialogTitle>
          <DialogDescription>{tr('Введите текст пометки.')}</DialogDescription>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (draft && label.trim())
                commit({ ...draft, w: Math.max(100, label.length * 17), h: 35, content: label });
            }}
          >
            <input
              autoFocus
              className="ink ink-input"
              aria-label={tr('Текст пометки')}
              placeholder={tr('Подпись на карте')}
              maxLength={120}
              value={label}
              onChange={(e) => text(e.target.value)}
            />
            <button className="p-3">{tr('Добавить')}</button>
          </form>
        </DialogContent>
      </Dialog>
      <input
        hidden
        type="file"
        ref={image}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (f.size > 4000000 || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) {
            warn(tr('Выберите PNG, JPEG или WebP до 4 МБ'));
            return;
          }
          const pos = path.current[0];
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () =>
              commit({
                ...pos,
                id: '',
                kind: '9',
                w: 300,
                h: (300 * img.height) / img.width,
                content: img.src,
              });
            img.onerror = () => warn(tr('Не удалось открыть изображение'));
            img.src = String(reader.result);
          };
          reader.readAsDataURL(f);
        }}
      />
      {mode !== '1' && (
        <span className="mode-tip">
          {error || tr(tools.find((t) => t[0] === mode)?.[1] ?? '')} {tr('· Esc — выход')}
        </span>
      )}
    </>
  );
}

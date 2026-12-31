import { tr } from '@/i18n';
import { BaseEdge, Handle, type Position, type EdgeProps, type Edge } from '@xyflow/react';
import { sides, type Wire, type Box, wirePath } from './routes';
const names = { top: 'Сверху', right: 'Справа', bottom: 'Снизу', left: 'Слева' };
export function Ports({ inset }: { inset?: Record<(typeof sides)[number], number> } = {}) {
  return (
    <>
      {sides.map((side) => (
        <Handle
          key={side}
          type="source"
          position={side as Position}
          style={inset ? { [side]: inset[side] } : undefined}
          id={side}
          title={tr('Протянуть связь · ') + tr(names[side])}
        />
      ))}
    </>
  );
}
type PathData = { wire: Wire; boxes: Box[] };
export function RoutedEdge({ id, data, markerEnd, selected }: EdgeProps<Edge<PathData>>) {
  if (!data) return null;
  const { wire, boxes } = data;
  const path = wirePath(wire, boxes);
  if (!path.length) return null;
  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={markerEnd}
      interactionWidth={22}
      style={{
        stroke: selected ? 'var(--selected-wire, #b899ff)' : 'var(--wire-color, #e5dfee)',
        strokeWidth: 1.65,
        strokeDasharray: wire.dashed ? '7 5' : undefined,
        strokeLinecap: 'round',
      }}
    />
  );
}
export function WireEditor({
  wire,
  save,
  remove,
  close,
}: {
  wire: Wire;
  save: (w: Wire) => void;
  remove: () => void;
  close: () => void;
}) {
  return (
    <div className="wire-editor">
      {(['from', 'to'] as const).map((key) => (
        <label key={key}>
          {key === 'from' ? tr('Выход') : tr('Вход')}
          <select value={wire[key]} onChange={(e) => save({ ...wire, [key]: e.target.value })}>
            {sides.map((side) => (
              <option key={side} value={side}>
                {tr(names[side])}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button
        className={wire.dashed ? 'on' : ''}
        aria-pressed={wire.dashed}
        onClick={() => save({ ...wire, dashed: !wire.dashed })}
      >
        {tr('Пунктир')}
      </button>
      <button className="danger" onClick={remove}>
        {tr('Удалить связь')}
      </button>
      <button aria-label={tr('Закрыть настройки связи')} onClick={close}>
        ×
      </button>
    </div>
  );
}

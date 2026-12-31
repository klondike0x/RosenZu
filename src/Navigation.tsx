import { tr, locale } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import { MiniMap } from '@xyflow/react';
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react';

export function Overview({ finished }: { finished: Set<string> }) {
  const [collapsed, fold] = useState(false);
  return (
    <div className="overview nowheel">
      <button aria-expanded={!collapsed} onClick={() => fold(!collapsed)}>
        <MapIcon />
        {tr('Обзор')}
        {collapsed ? <ChevronUp /> : <ChevronDown />}
      </button>
      {!collapsed && (
        <MiniMap
          ariaLabel={tr('Обзор карты')}
          style={{ width: 144, height: 90 }}
          pannable
          zoomable
          nodeBorderRadius={1}
          nodeColor={(n) => (finished.has(n.id) ? '#4ab395' : '#736987')}
          maskColor="var(--overview-mask, #100b164d)"
          maskStrokeColor="#9385ff"
          maskStrokeWidth={1.5}
        />
      )}
    </div>
  );
}
type Milestone = { id: string; title: string; deadline?: string };
function today() {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}
export function Timeline({
  items,
  finished,
  focus,
}: {
  items: Milestone[];
  finished: Set<string>;
  focus: (id: string) => void;
}) {
  const [now, setNow] = useState(today);
  useEffect(() => {
    const timer = setInterval(() => setNow(today()), 60000);
    return () => clearInterval(timer);
  }, []);
  const cursor = useRef(new Map<string, number>());
  const groups = new Map<string, Milestone[]>();
  for (const item of items) {
    if (!item.deadline || !Number.isFinite(Date.parse(item.deadline))) continue;
    const list = groups.get(item.deadline) ?? [];
    list.push(item);
    groups.set(item.deadline, list);
  }
  const days = [...groups.keys()].sort();
  if (!days.length) return null;
  const first = Date.parse(days[0]),
    span = Date.parse(days[days.length - 1]) - first;
  return (
    <div className="timeline" role="group" aria-label={tr('Сроки этапов')}>
      <div className="scale">
        {days.map((day, index) => {
          const list = groups.get(day)!;
          const t = Date.parse(day);
          const offset = span ? (t - first) / span : 0.5;
          const state = list.every((s) => finished.has(s.id))
            ? 'complete'
            : t < now
              ? 'late'
              : t <= now + 3 * 86400000
                ? 'soon'
                : 'future';
          const date = new Date(t).toLocaleDateString(locale(), {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            timeZone: 'UTC',
          });
          const status = {
            complete: tr('Завершено'),
            late: tr('Срок прошёл'),
            soon: tr('В ближайшие три дня'),
            future: tr('Запланировано'),
          }[state];
          const names = list.map((s) => s.title || tr('Без названия'));
          return (
            <button
              key={day}
              className={'tick ' + state}
              style={{
                left: `calc(${offset * 100}% + ${index - offset * (days.length - 1)} * min(16px, ${100 / days.length}%))`,
                width: `min(14px,${100 / days.length}%)`,
              }}
              aria-label={date + ' · ' + names.join(', ')}
              onClick={() => {
                const idx = (cursor.current.get(day) ?? 0) % list.length;
                focus(list[idx].id);
                cursor.current.set(day, idx + 1);
              }}
            >
              <span
                className="date-tip"
                style={{ transform: 'translateX(-' + offset * 100 + '%)' }}
              >
                <strong>{date}</strong>
                <small>{status}</small>
                {names.map((name, j) => (
                  <span key={list[j].id}>{name}</span>
                ))}
                {list.length > 1 && <small>{tr('Повторный клик — следующий этап')}</small>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

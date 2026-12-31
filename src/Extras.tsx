import { useEffect, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { DialogTitle, DialogDescription } from './components/ui/dialog';
import { useConfirm } from './components/confirm/confirm-context';
import {
  BarChart3,
  PanelTop,
  LayoutGrid,
  Play,
  Trash2,
  FolderClock,
  Plus,
  Gamepad2,
  AppWindow,
  BookOpen,
  Rocket,
  Search,
  Maximize,
  Settings,
  FileJson,
  History,
  Focus,
  FilePlus,
  Undo2,
  Redo2,
} from 'lucide-react';
import type { Road } from './Board';
import { tr, locale } from './i18n';
import { templates, summary, say, localDay } from './road-tools';
import './extras.css';

type Item = { id: number; title: string; stamp: number; path: string };
export function Extras({
  panel,
  road,
  run,
  restore,
}: {
  panel: string;
  road: Road;
  run: (op: string) => void;
  restore: (road: Road) => void;
}) {
  const [query, search] = useState('');
  const [cursor, highlight] = useState(0);
  const [items, setItems] = useState<Item[]>();
  const [error, warn] = useState('');
  const [activity, record] = useState<Record<string, number>>({});
  const confirm = useConfirm();
  const commands: { op: string; title: string; icon: typeof Plus; key?: string }[] = [
    { op: 'add', title: tr('Новый этап'), icon: Plus, key: 'N' },
    { op: 'map', title: tr('Добавить карту'), icon: FilePlus },
    { op: 'templates', title: say('Шаблоны', 'Templates'), icon: PanelTop },
    { op: 'layout', title: say('Расставить этапы', 'Arrange stages'), icon: LayoutGrid },
    { op: 'play', title: say('Презентация', 'Present'), icon: Play, key: 'F5' },
    { op: 'focus', title: say('Режим фокуса', 'Focus mode'), icon: Focus, key: 'Ctrl + .' },
    { op: 'full', title: say('Полный экран', 'Full screen'), icon: Maximize, key: 'F11' },
    { op: 'stats', title: say('Статистика', 'Statistics'), icon: BarChart3 },
    { op: 'recent', title: say('Недавние файлы', 'Recent files'), icon: FolderClock },
    { op: 'open', title: tr('Открыть…'), icon: FolderClock, key: 'Ctrl + O' },
    { op: 'save', title: tr('Сохранить'), icon: FileJson, key: 'Ctrl + S' },
    { op: 'json', title: tr('Данные карты') + ' · JSON', icon: FileJson },
    { op: 'png', title: tr('Изображение') + ' · PNG', icon: FileJson },
    { op: 'versions', title: tr('Резервные копии'), icon: History },
    { op: 'bin', title: say('Корзина', 'Trash'), icon: Trash2 },
    { op: 'settings', title: tr('Настройки'), icon: Settings },
    { op: 'undo', title: tr('Отменить'), icon: Undo2, key: 'Ctrl + Z' },
    { op: 'redo', title: tr('Повторить'), icon: Redo2, key: 'Ctrl + Y' },
    ...road.stages.map((s) => ({
      op: 'go:' + s.id,
      title: s.title || tr('Без названия'),
      icon: Search,
      key: tr('Этап'),
    })),
  ].filter(
    (c) =>
      !(!road.stages.length && ['play', 'layout', 'png'].includes(c.op)) &&
      c.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    let active = true;
    if (panel === 'stats' && isTauri())
      invoke<Record<string, number>>('map_activity', { id: road.id })
        .then((a) => {
          if (active) record(a ?? {});
        })
        .catch((e) => warn(String(e)));
    if (panel === 'recent' || panel === 'bin') {
      if (!isTauri()) {
        warn(tr('Для работы с файлами запустите настольное приложение.'));
        return;
      }
      invoke<Item[]>(
        panel === 'recent' ? 'recent_files' : 'map_bin',
        panel === 'bin' ? { op: 'list' } : {},
      )
        .then((rows) => {
          if (active) setItems(rows ?? []);
        })
        .catch((e) => warn(String(e)));
    }
    return () => {
      active = false;
    };
  }, [panel, road.id]);
  const data = panel === 'stats' ? summary(road) : null;
  const days = Array.from({ length: 7 }, (_, i) => localDay(i - 6));
  const max = Math.max(1, ...Object.values(activity));
  const title =
    panel === 'commands' ? say('Команды', 'Commands') : commands.find((c) => c.op === panel)?.title;
  return (
    <div className="extras">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription className="pref-hint">
        {panel === 'bin'
          ? say(
              'Восстановление создаёт копию в текущей библиотеке.',
              'Restore adds a copy to the current library.',
            )
          : panel === 'templates'
            ? say(
                'Каждый шаблон открывается на новой карте.',
                'Each template creates a new roadmap.',
              )
            : panel === 'commands'
              ? say('↑ ↓ Выбор · Enter Выполнить', '↑ ↓ Select · Enter Run')
              : road.title}
      </DialogDescription>
      {error && <p role="alert">{tr(error)}</p>}
      {panel === 'commands' && (
        <>
          <input
            aria-label={say('Поиск команд', 'Search commands')}
            autoFocus
            placeholder={say('Найти действие или этап…', 'Find an action or stage…')}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              highlight(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && commands[cursor]) run(commands[cursor].op);
              if (['ArrowDown', 'ArrowUp'].includes(e.key) && commands.length) {
                e.preventDefault();
                const next =
                  (cursor + (e.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length;
                highlight(next);
                document.getElementById('cmd-' + next)?.scrollIntoView?.({ block: 'nearest' });
              }
            }}
          />
          <div className="cmd-list">
            {commands.map(({ op, title, icon: Icon, key }, i) => (
              <button id={'cmd-' + i} key={op} data-active={cursor === i} onClick={() => run(op)}>
                <Icon />
                {title}
                <kbd>{key}</kbd>
              </button>
            ))}
            {!commands.length && say('Нет результатов', 'No results')}
          </div>
        </>
      )}
      {panel === 'templates' && (
        <div className="template-grid">
          {templates().map(([name, list], i) => {
            const Icon = [Gamepad2, AppWindow, BookOpen, Rocket][i];
            return (
              <button key={name} onClick={() => run('template:' + i)}>
                <Icon />
                <strong>{name}</strong>
                <small>
                  {list
                    .split(';')
                    .map((l) => l.split('|')[0])
                    .join(' → ')}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {(panel === 'bin' || panel === 'recent') && (
        <div className="cmd-list">
          {!error && !items && tr('Обработка…')}
          {items?.length === 0 && say('Пока пусто', 'Nothing here yet')}
          {items?.map((it) => (
            <div className="bin-row" key={it.id}>
              {panel === 'recent' ? (
                <button onClick={() => run('recent:' + it.id)}>{it.path}</button>
              ) : (
                <>
                  <span>
                    {it.title || tr('Без названия')}
                    <small>{new Date(it.stamp * 1000).toLocaleString(locale())}</small>
                  </span>
                  <button
                    onClick={async () => {
                      try {
                        restore(await invoke<Road>('map_bin', { op: 'get', id: it.id }));
                      } catch (e) {
                        warn(String(e));
                      }
                    }}
                  >
                    {say('Восстановить', 'Restore')}
                  </button>
                  <button
                    title={say('Убрать из корзины', 'Remove from trash')}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: say('Удалить из корзины?', 'Remove from trash?'),
                          description: it.title,
                          destructive: true,
                          confirmLabel: tr('Удалить'),
                        })
                      ) {
                        try {
                          await invoke('map_bin', { op: 'purge', id: it.id });
                          setItems(items.filter((row) => row.id !== it.id));
                        } catch (e) {
                          warn(String(e));
                        }
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {data && (
        <>
          <div className="stat-line">
            <strong>{data.percent}%</strong>
            <span>
              {say('Выполнено', 'Completed')} {data.done} / {data.total}
            </span>
            <span>
              {say('Просрочено', 'Overdue')} {data.late.length}
            </span>
          </div>
          <small>
            {say(
              'Подзадачи учитываются вместо родительских задач.',
              'Subtasks replace their parents in these totals.',
            )}
          </small>
          <h3>{say('Сохранённые изменения · 7 дней', 'Saved changes · 7 days')}</h3>
          <div className="week">
            {days.map((day) => (
              <span key={day}>
                {activity[day] ?? 0}
                <i style={{ height: 3 + ((activity[day] ?? 0) * 48) / max }} />
                {day.slice(-2)}
              </span>
            ))}
          </div>
          <h3>{say('Сроки этапов и задач', 'Stage and task deadlines')}</h3>
          {[
            ...road.stages
              .filter(
                (s) =>
                  s.deadline && (!s.tasks.length || s.tasks.some((t) => t.status !== 'Готово')),
              )
              .map((s) => ({ date: s.deadline!, title: s.title })),
            ...data.late,
            ...data.next,
          ]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((item, i) => (
              <p key={i} className={item.date < localDay() ? 'late' : ''}>
                {item.date} · {item.title}
              </p>
            ))}
        </>
      )}
    </div>
  );
}

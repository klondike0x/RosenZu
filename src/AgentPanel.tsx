import { tr } from '@/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { Bot, Copy, ArrowLeft } from 'lucide-react';
import { DialogTitle, DialogDescription } from './components/ui/dialog';
import { planRoad, snapshot } from './agentPlan';
import type { Road } from './Board';
import './agents.css';

export function AgentPanel({
  road,
  back,
  apply,
  settings,
}: {
  road: Road;
  back: () => void;
  apply: (road: Road) => void;
  settings?: (status: string) => React.ReactNode;
}) {
  const [path, setPath] = useState('');
  const [port, setPort] = useState(0);
  const [preferred, prefer] = useState('');
  const [control, allow] = useState(false);
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');
  const [copied, copy] = useState(false);
  const [preview, show] = useState<Road>();
  const connection = useRef({ token: '', revision: '' });
  const { token, revision } = connection.current;
  const alive = useRef(false);
  const visible = !settings;
  useEffect(() => {
    if (visible && !path && isTauri())
      invoke<string>('mcp_path')
        .then(setPath)
        .catch((e) => warn(tr(String(e))));
  }, [visible, path]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (isTauri() && connection.current.token)
        void invoke('mcp_close', { token: connection.current.token });
    };
  }, []);
  const stop = useCallback(async () => {
    await invoke('mcp_close', { token });
    connection.current = { token: '', revision: '' };
    setPort(0);
    allow(false);
  }, [token]);
  async function toggle() {
    lock(true);
    warn('');
    try {
      if (port) await stop();
      else {
        const preferredPort = Number(preferred);
        if (
          preferred &&
          (!Number.isInteger(preferredPort) || preferredPort < 1024 || preferredPort > 65535)
        )
          throw Error(tr('Укажите порт от 1024 до 65535 или оставьте поле пустым.'));
        connection.current = { token: crypto.randomUUID(), revision: crypto.randomUUID() };
        const current = connection.current;
        const p = await invoke<number>('mcp_open', {
          token: current.token,
          preferredPort,
          snapshot: snapshot(road, current.revision),
        });
        if (!alive.current) await invoke('mcp_close', { token: current.token });
        else setPort(p);
      }
    } catch (e) {
      warn(tr(String(e)));
    } finally {
      lock(false);
    }
  }
  async function permission(enabled: boolean) {
    lock(true);
    try {
      await invoke('mcp_control', { token, enabled });
      allow(enabled);
    } catch (e) {
      warn(tr(String(e)));
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (!port || busy) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const raw = await invoke<unknown>('mcp_poll', { token });
        if (cancelled || !raw) return;
        clearInterval(timer);
        const next = planRoad(road, revision, raw);
        await stop();
        show(next);
      } catch (e) {
        if (cancelled) return;
        clearInterval(timer);
        await stop();
        warn(tr(String(e)));
      }
    }, 700);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [busy, port, token, revision, road, stop]);
  // Keep the session and polling alive while displaying the parent settings page.
  if (settings)
    return settings(preview ? tr('План на проверку') : port ? tr('Доступ открыт') : 'MCP');
  const command = "codex mcp add rosenzu -- '" + path.replaceAll("'", "''") + "'";
  const oldTasks = new Set(road.stages.flatMap((s) => s.tasks.map((t) => t.id)));
  return (
    <div className="agents">
      <DialogTitle>
        <Bot size={19} />
        {tr('ИИ-агенты')}
      </DialogTitle>
      <DialogDescription>
        {tr('Карта «')}
        {road.title || tr('Без названия')}»
      </DialogDescription>
      {preview ? (
        <>
          <h3>
            {tr('Предложенный план ·')} {preview.title}
          </h3>
          <p>
            {tr(
              'Порядок, расположение и связи между этапами будут заменены. Существующие задачи сохранятся. Пунктиром отмечены параллельные ветки.',
            )}
          </p>
          <ol>
            {preview.stages.map((s, i) => {
              const parents = preview.wires
                ?.filter((w) => w.target === s.id && !w.hidden)
                .map((w) => preview.stages.findIndex((a) => a.id === w.source) + 1)
                .filter(Boolean);
              const old = road.stages.find((a) => a.id === s.id);
              return (
                <li key={s.id}>
                  <strong>
                    {i + 1}. {s.title}
                  </strong>
                  <small>
                    {old
                      ? old.title !== s.title
                        ? tr('Было «') + old.title + '»'
                        : tr('Существующий этап')
                      : tr('Новый этап')}{' '}
                    · {parents?.length ? tr('После ') + parents.join(', ') : tr('Начало ветки')}
                  </small>
                  {s.tasks
                    .filter((t) => !oldTasks.has(t.id))
                    .map((t) => (
                      <div key={t.id}>
                        ＋ {t.title}
                        {t.subtasks?.map((c) => (
                          <small key={c.id} style={{ paddingLeft: 12 }}>
                            ↳ {c.title}
                          </small>
                        ))}
                      </div>
                    ))}
                </li>
              );
            })}
          </ol>
          <footer>
            <button
              onClick={() => {
                show(undefined);
                back();
              }}
            >
              {tr('Отклонить')}
            </button>
            <button className="accept" onClick={() => apply(preview)}>
              {tr('Применить план')}
            </button>
          </footer>
        </>
      ) : (
        <>
          <label>
            <input
              type="checkbox"
              checked={!!port}
              disabled={!path || busy}
              onChange={() => void toggle()}
            />
            {tr('Разрешить ИИ читать эту карту')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={control}
              disabled={!port || busy}
              onChange={(e) => void permission(e.target.checked)}
            />
            {tr('Принимать планы на проверку')}
          </label>
          <div className="agent-port">
            {tr('Локальный порт')}{' '}
            <input
              type="number"
              aria-label={tr('Локальный порт')}
              min={1024}
              max={65535}
              value={port || preferred}
              placeholder={tr('Авто')}
              disabled={!!port || busy}
              onChange={(e) => prefer(e.target.value)}
            />
            <small>{port ? tr('Доступ открыт') : tr('Доступ закрыт')}</small>
          </div>
          <p>
            {tr(
              'Возврат к настройкам сохраняет доступ. Сеанс завершится при закрытии настроек, получении плана или через 15 минут. Агент получает названия, статусы и связи. Облачный клиент может отправить их своей модели.',
            )}
          </p>
          {path ? (
            <details>
              <summary>{tr('Подключение по MCP')}</summary>
              <p>
                {tr(
                  'Выполните один раз в PowerShell и перезапустите Codex. Для других клиентов выберите stdio и укажите путь к программе без аргументов.',
                )}
              </p>
              <code>{command}</code>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(command);
                    copy(true);
                  } catch {
                    warn(tr('Выделите и скопируйте команду вручную.'));
                  }
                }}
              >
                <Copy size={14} />
                {copied ? tr('Скопировано') : tr('Копировать команду')}
              </button>
              <p>{tr('Пример запроса для ИИ')}</p>
              <code>
                {tr(
                  'Прочитай карту через read_map. Составь план запуска проекта с задачами и параллельными ветками. Отправь через propose_plan.',
                )}
              </code>
            </details>
          ) : (
            !isTauri() && <p>{tr('Подключение доступно в приложении для Windows.')}</p>
          )}
          {error && <p role="alert">{error}</p>}
          <footer>
            <button onClick={back}>
              <ArrowLeft size={14} />
              {tr('К настройкам')}
            </button>
            {!!port && (
              <button disabled={busy} onClick={() => void toggle()}>
                {tr('Закрыть доступ')}
              </button>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

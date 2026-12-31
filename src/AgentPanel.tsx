import { tr } from '@/i18n';
import { useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { Bot, Copy, ArrowLeft } from 'lucide-react';
import { DialogTitle, DialogDescription } from './components/ui/dialog';
import type { useAgentSession } from './useAgentSession';
import type { Road } from './Board';
import './agents.css';

export function AgentPanel({
  road,
  back,
  apply,
  session,
}: {
  road: Road;
  back: () => void;
  apply: (road: Road) => void;
  session: ReturnType<typeof useAgentSession>;
}) {
  const [copied, copy] = useState(false);
  const {
    path,
    port,
    preferred,
    prefer,
    control,
    busy,
    error,
    warn,
    preview,
    show,
    toggle,
    permission,
  } = session;
  const command = "codex mcp add rosenzu -- '" + path.replaceAll("'", "''") + "' --mcp";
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
              'После закрытия настроек доступ к снимку карты остаётся открытым до 15 минут. Отключите его кнопкой рядом с MCP на верхней панели. Агент получает названия, статусы и связи. Облачный клиент может отправить их своей модели.',
            )}
          </p>
          {path ? (
            <details>
              <summary>{tr('Подключение по MCP')}</summary>
              <p>
                {tr(
                  'Выполните один раз в PowerShell и перезапустите Codex. Для других клиентов выберите stdio и укажите путь к rosenzu.exe с аргументом --mcp.',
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

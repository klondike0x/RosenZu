import { useState } from 'react';
import type { useUpdates } from './useUpdates';
import { ArrowLeft, Download, RefreshCw, Power } from 'lucide-react';
import * as Switch from '@radix-ui/react-switch';
import { DialogTitle, DialogDescription } from './components/ui/dialog';
import { say } from './road-tools';
import { version } from '../package.json';
import './updates.css';

export function UpdatePanel({
  model,
  back,
}: {
  model: ReturnType<typeof useUpdates>;
  back: () => void;
}) {
  const { auto, toggle, release, check, install, blocked, state, percent, installing } = model;
  const [confirmed, confirm] = useState(false);
  const messages: Record<string, string> = {
    idle: say('Проверка ещё не выполнялась.', 'No check yet.'),
    checking: say('Проверяем GitHub Releases…', 'Checking GitHub Releases…'),
    unconfigured: say(
      'Канал обновлений ещё не подключён. Эта сборка не обращается к GitHub.',
      'The update channel is not configured. This build does not contact GitHub.',
    ),
    unsupported: say('Обновления доступны для Windows.', 'Updates are available for Windows.'),
    current: say('У вас последняя версия.', 'You’re up to date.'),
    available: say('Доступна новая версия', 'A new version is available'),
    error: say(
      'Не удалось проверить обновления. Проверьте подключение и повторите попытку.',
      'Unable to check for updates. Check your connection and try again.',
    ),
    failed: say(
      'Не удалось загрузить, проверить или установить обновление. Попробуйте снова.',
      'Could not download, verify or install the update. Please try again.',
    ),
    changed: say(
      'Выпуск изменился. Проверьте обновления ещё раз.',
      'The release changed. Check for updates again.',
    ),
    installing:
      percent === 100
        ? say('Запускаем установщик…', 'Starting installer…')
        : say('Загрузка и проверка подписи…', 'Downloading and verifying signature…'),
    started: say('Установщик запущен.', 'Installer started.'),
  };
  const label = say('Проверять при запуске', 'Check on startup');
  return (
    <>
      <DialogTitle className="pref-title">
        <Download />
        {say('Обновления', 'Updates')}
      </DialogTitle>
      <DialogDescription className="pref-hint">
        {say('Установлена версия', 'Installed version')} · RosenZu {version}
      </DialogDescription>
      <div className="update-card">
        <strong role="status">{messages[state]}</strong>
        {release && (
          <>
            <b>RosenZu {release.version}</b>
            {release.notes && <p>{release.notes}</p>}
          </>
        )}
        {installing && (
          <progress aria-label={messages[state]} max={100} value={percent || undefined} />
        )}
        {release &&
          !installing &&
          (blocked ? (
            <p>
              {say(
                'Сначала дождитесь сохранения карты. Если оно не удалось, сохраните копию через «Файл».',
                'Wait for the map to save. If saving failed, use File to save a copy.',
              )}
            </p>
          ) : (
            confirmed && (
              <p>
                {say(
                  'Программа закроется для установки. Для портативной версии будет запущен обычный установщик Windows.',
                  'RosenZu will close for installation. Portable builds will start the standard Windows installer.',
                )}
              </p>
            )
          ))}
        <div className="update-actions">
          {!installing && release && (
            <button
              disabled={blocked || state === 'checking'}
              onClick={() => {
                if (!confirmed) confirm(true);
                else {
                  confirm(false);
                  void install();
                }
              }}
            >
              {confirmed
                ? say('Закрыть и установить', 'Close and install')
                : say('Установить обновление', 'Install update')}
            </button>
          )}
          {!installing &&
            (confirmed ? (
              <button onClick={() => confirm(false)}>{say('Отмена', 'Cancel')}</button>
            ) : (
              <button disabled={state === 'checking'} onClick={() => void check()}>
                <RefreshCw size={14} />
                {say('Проверить обновления', 'Check for updates')}
              </button>
            ))}
        </div>
      </div>
      <div className="pref-options">
        <label>
          <Power />
          {label}
          <Switch.Root
            aria-label={label}
            className="pref-switch"
            checked={auto}
            onCheckedChange={toggle}
          >
            <Switch.Thumb />
          </Switch.Root>
        </label>
      </div>
      <p className="pref-hint">
        {say(
          'Проверка через GitHub Releases не передаёт карты. Установка только с вашего согласия.',
          'Checks use GitHub Releases without sending maps. Installation requires your approval.',
        )}
      </p>
      <button className="agent-entry" disabled={installing} onClick={back}>
        <ArrowLeft size={15} />
        {say('К настройкам', 'Back to settings')}
      </button>
    </>
  );
}

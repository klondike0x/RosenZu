import { useTraySetting } from './desktop';
import { useEffect, useState } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Copy, Minus, Square, X } from 'lucide-react';
import { tr, useLanguage } from './i18n';
import logo from '../src-tauri/icons/32x32.png';
import './window-bar.css';

export function WindowBar() {
  useLanguage();
  const tray = useTraySetting();
  const [visible, setVisible] = useState(false);
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    const win = getCurrentWindow();
    let active = true;
    const update = async () => {
      const state = await win.isMaximized();
      if (active) setMaximized(state);
    };
    const listener = win.isDecorated().then(async (decorated) => {
      if (!active || decorated) return;
      setVisible(true);
      void update();
      return win.onResized(update);
    });
    return () => {
      active = false;
      void listener.then((stop) => stop?.());
    };
  }, []);
  if (!visible) return null;
  const win = getCurrentWindow();
  const sizeLabel = maximized ? tr('Восстановить размер') : tr('Развернуть окно');
  return (
    <div className="window-bar">
      <div className="window-brand" data-tauri-drag-region>
        <img src={logo} alt="" draggable={false} />
        <span>
          Rosen<b>Zu</b>
        </span>
      </div>
      <button
        title={tr('Свернуть окно')}
        aria-label={tr('Свернуть окно')}
        onClick={() => win.minimize()}
      >
        <Minus />
      </button>
      <button title={sizeLabel} aria-label={sizeLabel} onClick={() => win.toggleMaximize()}>
        {maximized ? <Copy /> : <Square />}
      </button>
      <button
        title={tray ? tr('Свернуть в трей') : tr('Закрыть окно')}
        aria-label={tr('Закрыть окно')}
        onClick={() => win.close()}
      >
        <X />
      </button>
    </div>
  );
}

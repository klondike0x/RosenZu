import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { locale } from './i18n';

const key = 'closeToTray';
const enabled = () => localStorage.getItem(key) !== 'off';
function subscribe(update: () => void) {
  window.addEventListener('rosenzu-tray-change', update);
  return () => window.removeEventListener('rosenzu-tray-change', update);
}
export function useTraySetting() {
  return useSyncExternalStore(subscribe, enabled);
}
export function setTraySetting(value: boolean) {
  localStorage.setItem(key, value ? 'on' : 'off');
  window.dispatchEvent(new Event('rosenzu-tray-change'));
}

export function useDesktopClose(
  quit: () => Promise<void>,
  fail: (reason: string) => void,
  beforeHide: () => void,
) {
  const current = useRef({ quit, fail, beforeHide });
  useLayoutEffect(() => {
    current.current = { quit, fail, beforeHide };
  });
  useEffect(() => {
    if (!isTauri()) return;
    const win = getCurrentWindow();
    let active = true,
      handling = false;
    async function request(exit: boolean) {
      if (!active || handling) return;
      handling = true;
      try {
        if (!exit && enabled()) {
          current.current.beforeHide();
          await invoke('hide_to_tray', { russian: locale() === 'ru-RU' });
        } else await current.current.quit();
      } catch (e) {
        current.current.fail(String(e));
      } finally {
        handling = false;
      }
    }
    const listeners = [
      win.listen('rosenzu-quit', () => request(true)),
      win.onCloseRequested((e) => {
        e.preventDefault();
        return request(false);
      }),
    ];
    return () => {
      active = false;
      for (const listener of listeners) void listener.then((stop) => stop());
    };
  }, []);
}

export function useLaunchScreen(ready: boolean) {
  useEffect(() => {
    const el = document.getElementById('launch-screen');
    if (!el || !ready) return;
    if (!isTauri()) {
      el.hidden = true;
      return;
    }
    let frame = 0,
      fade = 0,
      hide = 0;
    function cancel() {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    }
    const play = () => {
      cancel();
      el.hidden = false;
      el.classList.remove('launch-done', 'launch-playing');
      // Start the clock after WebView has painted the splash background.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          el.classList.add('launch-playing');
          fade = window.setTimeout(
            () => {
              el.classList.add('launch-done');
              hide = window.setTimeout(
                () => {
                  el.hidden = true;
                },
                reduced ? 0 : 440,
              );
            },
            reduced ? 1100 : 2100,
          );
        });
      });
    };
    play();
    const listener = getCurrentWindow().listen('rosenzu-launch', play);
    return () => {
      cancel();
      void listener.then((stop) => stop());
    };
  }, [ready]);
}

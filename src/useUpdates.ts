import { useCallback, useEffect, useRef, useState } from 'react';
import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import links from './project-links.json';

type Release = { version: string; notes: string };
const preference = 'rosenzu.checkUpdates';
export function useUpdates(ready: boolean, blocked: boolean) {
  const [auto, setAuto] = useState(() => localStorage.getItem(preference) !== 'off');
  const [state, status] = useState(links.repository ? 'idle' : 'unconfigured');
  const [release, setRelease] = useState<Release | null>(null);
  const [percent, setPercent] = useState(0);
  const running = useRef(false);
  const started = useRef(false);
  const check = useCallback(async () => {
    if (running.current || !isTauri()) return;
    running.current = true;
    started.current = true;
    status('checking');
    try {
      const result = await invoke<Release | null>('check_update');
      setRelease(result);
      status(result ? 'available' : 'current');
    } catch (e) {
      status(
        String(e) === 'unconfigured'
          ? 'unconfigured'
          : String(e) === 'unsupported'
            ? 'unsupported'
            : 'error',
      );
    } finally {
      running.current = false;
    }
  }, []);
  useEffect(() => {
    if (!ready || started.current || !isTauri()) return;
    if (!auto || !links.repository) {
      started.current = true;
      return;
    }
    const timer = window.setTimeout(() => void check(), 3000);
    return () => window.clearTimeout(timer);
  }, [ready, auto, check]);
  async function install() {
    if (!release || blocked || running.current) return;
    running.current = true;
    status('installing');
    setPercent(0);
    try {
      const progress = new Channel<number>();
      progress.onmessage = setPercent;
      await invoke('install_update', { version: release.version, progress });
      status('started');
    } catch (e) {
      if (String(e) === 'changed') {
        setRelease(null);
        status('changed');
      } else status('failed');
    } finally {
      running.current = false;
    }
  }
  return {
    auto,
    toggle: (v: boolean) => {
      localStorage.setItem(preference, v ? 'on' : 'off');
      setAuto(v);
    },
    check,
    install,
    blocked,
    release,
    state,
    percent,
    installing: state === 'installing',
  };
}

import { tr } from '@/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { planRoad, snapshot } from './agentPlan';
import type { Road } from './Board';

export function useAgentSession(road: Road, visible: boolean) {
  const [path, setPath] = useState('');
  const [port, setPort] = useState(0);
  const [preferred, prefer] = useState('');
  const [control, allow] = useState(false);
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');

  const [preview, show] = useState<Road>();
  const connection = useRef({ token: '', revision: '' });
  const { token, revision } = connection.current;
  const source = useRef<Road | undefined>(undefined);

  useEffect(() => {
    if (visible && !path && isTauri())
      invoke<string>('mcp_path')
        .then(setPath)
        .catch((e) => warn(tr(String(e))));
  }, [visible, path]);
  useEffect(() => {
    return () => {
      const { token } = connection.current;
      connection.current = { token: '', revision: '' };
      if (token) void invoke('mcp_close', { token });
    };
  }, []);
  const disconnect = useCallback(() => {
    const active = connection.current.token;
    connection.current = { token: '', revision: '' };
    setPort(0);
    allow(false);
    lock(false);
    if (active) void invoke('mcp_close', { token: active }).catch((e) => warn(String(e)));
  }, []);
  const reset = useCallback(() => {
    disconnect();
    source.current = undefined;
    show(undefined);
    warn('');
    prefer('');
  }, [disconnect]);
  useEffect(() => {
    reset();
  }, [road.id, reset]);
  useEffect(() => {
    if (preview && source.current !== road) {
      show(undefined);
      warn(tr('План не соответствует формату или версия карты устарела.'));
    }
  }, [road, preview]);
  async function toggle() {
    lock(true);
    warn('');
    try {
      if (port) disconnect();
      else {
        const preferredPort = Number(preferred);
        if (
          preferred &&
          (!Number.isInteger(preferredPort) || preferredPort < 1024 || preferredPort > 65535)
        )
          throw Error(tr('Укажите порт от 1024 до 65535 или оставьте поле пустым.'));
        connection.current = { token: crypto.randomUUID(), revision: crypto.randomUUID() };
        const current = connection.current;
        source.current = road;
        const p = await invoke<number>('mcp_open', {
          token: current.token,
          preferredPort,
          snapshot: snapshot(road, current.revision),
        });
        if (current !== connection.current) await invoke('mcp_close', { token: current.token });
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
      if (connection.current.token === token) allow(enabled);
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
        if (source.current !== road)
          throw Error(tr('План не соответствует формату или версия карты устарела.'));
        const next = planRoad(road, revision, raw);
        await invoke('mcp_close', { token });
        if (cancelled || connection.current.token !== token) return;
        connection.current = { token: '', revision: '' };
        setPort(0);
        allow(false);
        show(next);
      } catch (e) {
        if (cancelled) return;
        clearInterval(timer);
        disconnect();
        warn(tr(String(e)));
      }
    }, 700);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [busy, port, token, revision, road, disconnect]);
  return {
    path,
    port,
    preferred,
    prefer,
    control,
    busy,
    error,
    warn,
    preview: source.current === road ? preview : undefined,
    show,
    toggle,
    permission,
    reset,
    disconnect,
    status: preview ? tr('План на проверку') : port ? tr('Доступ открыт') : 'MCP',
  };
}

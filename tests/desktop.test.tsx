import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { setTraySetting, useDesktopClose, useLaunchScreen } from '../src/desktop';
import { setLanguage } from '../src/i18n';

const api = vi.hoisted(() => ({ invoke: vi.fn(), listen: vi.fn(), onCloseRequested: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: api.invoke }));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => api }));

it('distinguishes closing the window from explicit quit and respects live preferences', async () => {
  api.listen.mockResolvedValue(() => {});
  api.onCloseRequested.mockResolvedValue(() => {});
  const quit = vi.fn(async () => {}),
    fail = vi.fn(),
    hide = vi.fn();
  setLanguage('ru');
  renderHook(() => useDesktopClose(quit, fail, hide));
  const close = api.onCloseRequested.mock.calls[0][0];
  const event = { preventDefault: vi.fn() };
  await close(event);
  expect(event.preventDefault).toHaveBeenCalledOnce();
  expect(hide).toHaveBeenCalledOnce();
  expect(api.invoke).toHaveBeenCalledWith('hide_to_tray', { russian: true });
  expect(quit).not.toHaveBeenCalled();
  expect(api.listen.mock.calls[0][0]).toBe('rosenzu-quit');
  await api.listen.mock.calls[0][1]();
  expect(quit).toHaveBeenCalledOnce();
  api.invoke.mockRejectedValueOnce(new Error('tray unavailable'));
  await close(event);
  expect(fail).toHaveBeenCalledWith('Error: tray unavailable');
  setTraySetting(false);
  await close(event);
  expect(quit).toHaveBeenCalledTimes(2);
  setLanguage('en');
});

it.each([false, true])(
  'times the splash from visible frames and replays on launch (reduced motion %s)',
  (reduced) => {
    vi.useFakeTimers();
    api.listen.mockClear().mockResolvedValue(() => {});
    const media = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: reduced });
    const splash = document.createElement('div');
    splash.id = 'launch-screen';
    document.body.append(splash);
    try {
      const hook = renderHook((ready: boolean) => useLaunchScreen(ready), { initialProps: false });
      vi.advanceTimersByTime(2000);
      expect(splash.hidden).toBe(false);
      hook.rerender(true);
      expect(splash).not.toHaveClass('launch-playing');
      vi.advanceTimersByTime(1000);
      expect(splash).toHaveClass('launch-playing');
      expect(splash).not.toHaveClass('launch-done');
      vi.advanceTimersByTime(1200);
      expect(splash.hidden).toBe(reduced);
      expect(splash).toHaveClass('launch-done');
      vi.advanceTimersByTime(500);
      expect(splash.hidden).toBe(true);
      expect(api.listen.mock.calls[0][0]).toBe('rosenzu-launch');
      api.listen.mock.calls[0][1]();
      vi.advanceTimersByTime(100);
      expect(splash.hidden).toBe(false);
      expect(splash).toHaveClass('launch-playing');
      expect(splash).not.toHaveClass('launch-done');
      hook.unmount();
    } finally {
      window.matchMedia = media;
      vi.useRealTimers();
      splash.remove();
    }
  },
);

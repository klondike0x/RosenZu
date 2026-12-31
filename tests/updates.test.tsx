import { act, renderHook, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { useUpdates } from '@/useUpdates';
import { UpdatePanel } from '@/Updates';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import links from '@/project-links.json';
import { setLanguage } from '@/i18n';

vi.mock('@/project-links.json', () => ({ default: { repository: '' } }));
vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  invoke: vi.fn(),
  Channel: class {},
}));
const call = vi.mocked(invoke);
beforeEach(() => {
  call.mockReset();
  links.repository = 'https://github.com/example/app';
  setLanguage('en');
});
afterEach(() => vi.useRealTimers());

it('waits for the workspace and checks once without sending any map data', async () => {
  vi.useFakeTimers();
  call.mockResolvedValue(null);
  const hook = renderHook((ready: boolean) => useUpdates(ready, false), { initialProps: false });
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(call).not.toHaveBeenCalled();
  hook.rerender(true);
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(call.mock.calls).toEqual([['check_update']]);
  expect(hook.result.current.state).toBe('current');
});
it('never polls without a repository and explains why manual checks are unavailable', async () => {
  links.repository = '';
  vi.useFakeTimers();
  const hook = renderHook(() => useUpdates(true, false));
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(call).not.toHaveBeenCalled();
  call.mockRejectedValue('unconfigured');
  await act(() => hook.result.current.check());
  expect(hook.result.current.state).toBe('unconfigured');
});
it('keeps checks manual after opt-out and handles network failures', async () => {
  vi.useFakeTimers();
  const hook = renderHook(() => useUpdates(true, false));
  act(() => hook.result.current.toggle(false));
  hook.unmount();
  const next = renderHook(() => useUpdates(true, false));
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(call).not.toHaveBeenCalled();
  call.mockRejectedValueOnce('check');
  await act(() => next.result.current.check());
  expect(next.result.current.state).toBe('error');
});
it('blocks installation while unsaved and requires confirmation for the selected version', async () => {
  const hook = renderHook((blocked: boolean) => useUpdates(true, blocked), { initialProps: true });
  call.mockResolvedValueOnce({ version: '0.2.0', notes: 'New features' });
  await act(() => hook.result.current.check());
  await act(() => hook.result.current.install());
  expect(call).toHaveBeenCalledTimes(1);
  const panel = () => (
    <Dialog open>
      <DialogContent>
        <UpdatePanel model={hook.result.current} back={() => {}} />
      </DialogContent>
    </Dialog>
  );
  const ui = render(panel());
  expect(screen.getByText('Install update')).toBeDisabled();
  hook.rerender(false);
  ui.rerender(panel());
  fireEvent.click(screen.getByText('Install update'));
  expect(call).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Cancel'));
  expect(call).toHaveBeenCalledTimes(1);
  call.mockRejectedValueOnce('changed');
  fireEvent.click(screen.getByText('Install update'));
  await act(async () => {
    fireEvent.click(screen.getByText('Close and install'));
  });
  expect(call).toHaveBeenLastCalledWith('install_update', {
    version: '0.2.0',
    progress: expect.anything(),
  });
  expect(hook.result.current.state).toBe('changed');
  expect(hook.result.current.release).toBeNull();
});

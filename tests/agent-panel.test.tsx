import { beforeEach } from 'vitest';
import { setLanguage } from '@/i18n';
beforeEach(() => setLanguage('ru'));
import { it, expect, vi } from 'vitest';
import { act, renderHook, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useAgentSession } from '@/useAgentSession';
import { AgentPanel } from '@/AgentPanel';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { invoke } from '@tauri-apps/api/core';
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: vi.fn() }));
it('only applies a proposal after preview and closes the session first', async () => {
  let rev = '',
    write = false;
  vi.mocked(invoke).mockImplementation(async (name, payload) => {
    const args = payload as { snapshot: { revision: string }; enabled: boolean };
    if (name === 'mcp_path') return "C:/User's Apps/RosenZu/rosenzu.exe";
    if (name === 'mcp_open') {
      rev = args.snapshot.revision;
      return 7979;
    }
    if (name === 'mcp_control') write = args.enabled;
    if (name === 'mcp_poll' && write)
      return { revision: rev, stages: [{ key: 'start', title: 'Прототип' }] };
    return null;
  });
  const apply = vi.fn();
  const road = { id: 'a', title: 'Тест', stages: [] };
  function Panel() {
    const session = useAgentSession(road, true);
    return <AgentPanel road={road} session={session} back={vi.fn()} apply={apply} />;
  }
  render(
    <Dialog open>
      <DialogContent>
        <Panel />
      </DialogContent>
    </Dialog>,
  );
  const read = screen.getByLabelText('Разрешить ИИ читать эту карту');
  await waitFor(() => expect(read).toBeEnabled());
  expect(
    screen.getByText("codex mcp add rosenzu -- 'C:/User''s Apps/RosenZu/rosenzu.exe' --mcp"),
  ).toBeInTheDocument();
  fireEvent.click(read);
  const control = screen.getByLabelText('Принимать планы на проверку');
  await waitFor(() => expect(control).toBeEnabled());
  fireEvent.click(control);
  const accept = await screen.findByText('Применить план', {}, { timeout: 3000 });
  expect(invoke).toHaveBeenCalledWith('mcp_close', expect.anything());
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(accept);
  expect(apply.mock.calls[0][0].stages[0].title).toBe('Прототип');
});

it('receives a proposal on the canvas and discards it after local edits', async () => {
  const road = { id: 'a', title: 'Map', stages: [] };
  let revision = '';
  vi.mocked(invoke).mockImplementation(async (name, payload) => {
    if (name === 'mcp_open') {
      revision = (payload as { snapshot: { revision: string } }).snapshot.revision;
      return 49746;
    }
    if (name === 'mcp_poll') return { revision, stages: [{ key: 'start', title: 'Prototype' }] };
    return null;
  });
  const { result, rerender } = renderHook((r) => useAgentSession(r, false), { initialProps: road });
  await act(() => result.current.toggle());
  await act(() => result.current.permission(true));
  await waitFor(() => expect(result.current.preview?.stages[0].title).toBe('Prototype'), {
    timeout: 3000,
  });
  expect(result.current.port).toBe(0);
  rerender({ ...road, title: 'Changed' });
  expect(result.current.preview).toBeUndefined();
  expect(result.current.error).toContain('устарела');
});

it('revokes the original token when the selected roadmap changes', async () => {
  vi.mocked(invoke)
    .mockClear()
    .mockImplementation(async (name) => (name === 'mcp_open' ? 49746 : null));
  const road = { id: 'a', title: 'Map', stages: [] };
  const { result, rerender } = renderHook((r) => useAgentSession(r, false), { initialProps: road });
  await act(() => result.current.toggle());
  const { token } = vi.mocked(invoke).mock.calls[0][1] as { token: string };
  rerender({ ...road, id: 'b' });
  expect(invoke).toHaveBeenCalledWith('mcp_close', { token });
  expect(result.current.port).toBe(0);
  expect(result.current.control).toBe(false);
});

import { beforeEach } from 'vitest';
import { setLanguage } from '@/i18n';
beforeEach(() => setLanguage('ru'));
import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AgentPanel } from '@/AgentPanel';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { invoke } from '@tauri-apps/api/core';
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: vi.fn() }));
it('only applies a proposal after preview and closes the session first', async () => {
  let rev = '',
    write = false;
  vi.mocked(invoke).mockImplementation(async (name, payload) => {
    const args = payload as { snapshot: { revision: string }; enabled: boolean };
    if (name === 'mcp_path') return 'rosenzu-mcp.exe';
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
  render(
    <Dialog open>
      <DialogContent>
        <AgentPanel road={{ id: 'a', title: 'Тест', stages: [] }} back={vi.fn()} apply={apply} />
      </DialogContent>
    </Dialog>,
  );
  const read = screen.getByLabelText('Разрешить ИИ читать эту карту');
  await waitFor(() => expect(read).toBeEnabled());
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

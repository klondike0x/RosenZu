import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WindowBar } from '@/WindowBar';
import { setLanguage } from '@/i18n';

const win = vi.hoisted(() => ({
  isDecorated: vi.fn(async () => false),
  isMaximized: vi.fn(async () => false),
  onResized: vi.fn(async (_handler: () => void) => vi.fn()),
  minimize: vi.fn(),
  toggleMaximize: vi.fn(),
  close: vi.fn(),
}));
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => win }));

it('uses native window actions and reflects maximization', async () => {
  setLanguage('ru');
  render(<WindowBar />);
  fireEvent.click(await screen.findByTitle('Свернуть окно'));
  fireEvent.click(screen.getByTitle('Развернуть окно'));
  win.isMaximized.mockResolvedValue(true);
  win.onResized.mock.calls[0][0]();
  await screen.findByTitle('Восстановить размер');
  fireEvent.click(screen.getByTitle('Свернуть в трей'));
  expect(win.minimize).toHaveBeenCalledOnce();
  expect(win.toggleMaximize).toHaveBeenCalledOnce();
  expect(win.close).toHaveBeenCalledOnce();
});

it('keeps the native title bar on decorated windows', async () => {
  win.isDecorated.mockResolvedValue(true);
  const { container } = render(<WindowBar />);
  await waitFor(() => expect(win.isDecorated).toHaveBeenCalled());
  expect(container).toBeEmptyDOMElement();
});

import { beforeEach } from 'vitest';
import { setLanguage } from '@/i18n';
beforeEach(() => setLanguage('ru'));
import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { invoke } from '@tauri-apps/api/core';
import { AboutProject } from '@/AboutProject';
import links from '@/project-links.json';
vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  invoke: vi.fn(),
}));
it('shows authorship and the offline GPL and opens only the chosen project link', () => {
  vi.mocked(invoke).mockResolvedValue(null);
  render(<AboutProject />);
  expect(screen.getByText('klondike0x')).toBeVisible();
  fireEvent.click(screen.getByText(/GNU GPL версии/));
  expect(screen.getByText(/Version 3, 29 June 2007/)).toBeVisible();
  if (!links.repository)
    expect(screen.getByRole('button', { name: /Поставить звезду/ })).toBeDisabled();
  expect(invoke).not.toHaveBeenCalled();
  const support = screen.getByRole('link', { name: /Поддержать/ });
  expect(support).toHaveAttribute('href', 'https://donatr.ee/klondike0x');
  fireEvent.click(support);
  expect(invoke).toHaveBeenCalledWith('open_project_link', { key: 'support' });
  if (links.repository) {
    const star = screen.getByRole('link', { name: /Поставить звезду/ });
    expect(star).toHaveAttribute('href', links.repository);
    fireEvent.click(star);
    expect(invoke).toHaveBeenLastCalledWith('open_project_link', { key: 'repository' });
  }
});

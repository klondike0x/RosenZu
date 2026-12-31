import { it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppProviders } from '@/app/providers';
import { Board } from '@/Board';
it('starts in English, switches in place and preserves roadmap data and progress', async () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  expect(document.documentElement.lang).toBe('en');
  fireEvent.click(screen.getByText('＋ Add stage'));
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Первый этап' } });
  fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'Высокий' } });
  fireEvent.click(screen.getByText('＋ New task'));
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Открыть файл' } });
  fireEvent.click(screen.getByRole('checkbox', { hidden: true }));
  expect(screen.getByLabelText('Status')).toHaveDisplayValue('Done');
  expect(screen.getByText('1 of 1 stage')).toBeInTheDocument();
  fireEvent.click(screen.getByTitle('Settings'));
  fireEvent.click(screen.getByText('Light'));
  expect(document.documentElement.dataset.boardTheme).toBe('light');
  fireEvent.click(screen.getByText('Русский'));
  expect(screen.getByText('Светлая')).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByText('Тёмная'));
  expect(document.documentElement.dataset.boardTheme).toBe('dark');
  expect(localStorage.getItem('rosenzu.language')).toBe('ru');
  expect(screen.getByText('Локальные настройки')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Закрыть'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByLabelText('Статус')).toHaveDisplayValue('Готово');
  expect(screen.getByLabelText('Название')).toHaveValue('Открыть файл');
  expect(screen.getByText('1 из 1 этапа')).toBeInTheDocument();
  expect(screen.getByText('Высокий приоритет')).toBeInTheDocument();
  fireEvent.click(screen.getByTitle('Настройки'));
  fireEvent.click(screen.getByText('English'));
  expect(screen.getByText('Local settings')).toBeVisible();
  expect(screen.getByLabelText('Title')).toHaveValue('Открыть файл');
  expect(screen.getByText('High priority')).toBeInTheDocument();
});

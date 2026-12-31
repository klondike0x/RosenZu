import { beforeEach } from 'vitest';
import { setLanguage } from '@/i18n';
beforeEach(() => setLanguage('ru'));
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BoardMenus } from '@/BoardMenus';
import { Board } from '@/Board';
import { AppProviders } from '@/app/providers';
it('keeps canvas colors per theme and commits a picker gesture once', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.click(screen.getByTitle('Настройки'));
  const root = document.documentElement;
  const canvas = () => root.style.getPropertyValue('--map-canvas');
  const switchTo = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  switchTo('Светлая');
  expect(root.dataset.boardTheme).toBe('light');
  expect(canvas()).toBe('#f5f3fa');
  const picker = screen.getByLabelText('Фон холста');
  for (const value of ['#dddddd', '#ffffff']) fireEvent.input(picker, { target: { value } });
  expect(canvas()).toBe('#f5f3fa');
  fireEvent.change(picker);
  expect(canvas()).toBe('#ffffff');
  switchTo('Тёмная');
  expect(canvas()).toBe('#0b080e');
  switchTo('Светлая');
  expect(canvas()).toBe('#ffffff');
  switchTo('Сбросить');
  expect(root.dataset.boardTheme).toBe('dark');
  expect(canvas()).toBe('#0b080e');
});
it('resets the visual theme when reopening the app', () => {
  const mount = () =>
    render(
      <AppProviders>
        <Board />
      </AppProviders>,
    );
  const view = mount();
  fireEvent.click(screen.getByTitle('Настройки'));
  fireEvent.click(screen.getByTitle('Океан'));
  const accent = () => document.documentElement.style.getPropertyValue('--map-accent');
  expect(accent()).toBe('#68b9ff');
  fireEvent.click(screen.getByText('Сбросить'));
  expect(accent()).toBe('#a780f7');
  fireEvent.change(screen.getByLabelText('Цвет акцента'), { target: { value: '#ab1234' } });
  expect(accent()).toBe('#ab1234');
  view.unmount();
  mount();
  expect(accent()).toBe('#a780f7');
});

it('routes file and export actions and disables PNG for an empty board', async () => {
  const action = vi.fn();
  const menu = (empty: boolean) => (
    <BoardMenus busy={false} empty={empty} action={action} remove={vi.fn()} help={vi.fn()} />
  );
  const view = render(menu(true));
  const open = (name: string) =>
    fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
  open('Экспорт');
  expect(await screen.findByRole('menuitem', { name: /PNG/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  fireEvent.click(screen.getByRole('menuitem', { name: /JSON/ }));
  view.rerender(menu(false));
  open('Экспорт');
  fireEvent.click(await screen.findByRole('menuitem', { name: /PNG/ }));
  open('Файл');
  fireEvent.click(await screen.findByRole('menuitem', { name: /Сохранить как/ }));
  expect(action.mock.calls).toEqual([['json'], ['png'], ['as']]);
});

it('restores the profile name and both display preferences', () => {
  const mount = () =>
    render(
      <AppProviders>
        <Board />
      </AppProviders>,
    );
  const view = mount();
  fireEvent.click(screen.getByTitle('Настройки'));
  fireEvent.change(screen.getByLabelText('Имя профиля'), { target: { value: 'Лена' } });
  for (const toggle of screen.getAllByRole('switch')) fireEvent.click(toggle);
  view.unmount();
  mount();
  fireEvent.click(screen.getByTitle('Настройки'));
  expect(screen.getByLabelText('Имя профиля')).toHaveValue('Лена');
  for (const name of ['Мини-карта', 'Шкала сроков'])
    expect(screen.getByRole('switch', { name })).not.toBeChecked();
  expect(screen.getByRole('switch', { name: 'Точки на холсте' })).toBeChecked();
});

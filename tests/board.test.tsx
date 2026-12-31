import { beforeEach } from 'vitest';
import { setLanguage } from '@/i18n';
beforeEach(() => setLanguage('ru'));
import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Board } from '@/Board';
import { AppProviders } from '@/app/providers';
import { useReactFlow } from '@xyflow/react';

it('blocks browser menus outside editable fields and keeps the canvas menu', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  const rightClick = (target: Element) =>
    fireEvent.contextMenu(target, { button: 2, clientX: 440, clientY: 180 });
  expect(rightClick(document.querySelector('nav')!)).toBe(false);
  expect(rightClick(document.querySelector('header')!)).toBe(false);
  expect(rightClick(screen.getByRole('searchbox'))).toBe(true);
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  expect(rightClick(document.querySelector('aside textarea')!)).toBe(true);
  expect(rightClick(document.querySelector('.frame')!)).toBe(false);
  expect(screen.getByRole('menuitem', { name: /Дублировать/ })).toBeVisible();
  fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.click(screen.getByTitle('Настройки'));
  expect(rightClick(screen.getByRole('dialog'))).toBe(false);
  expect(rightClick(screen.getByLabelText('Имя профиля'))).toBe(true);
});

it('keeps the sidebar search and stage filter when sliding the sidebar away and back', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  const search = screen.getByRole('searchbox');
  fireEvent.change(search, { target: { value: 'карта' } });
  fireEvent.click(screen.getByText('Активные'));
  fireEvent.click(screen.getByTitle('Свернуть боковую панель'));
  const toggle = screen.getByTitle('Развернуть боковую панель');
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(document.getElementById('roadmap-sidebar')?.inert).toBe(true);
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('searchbox')).toHaveValue('карта');
  expect(screen.getByText('Активные')).toHaveClass('on');
});

it('keeps the editor mounted during exit and cancels its removal on reopening', async () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  const slide = document.querySelector<HTMLElement>('.editor-slide')!;
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  Object.defineProperty(slide, 'getAnimations', { value: () => [{ finished }] });
  fireEvent.click(slide.querySelector('aside .line button')!);
  expect(slide).toHaveAttribute('aria-hidden', 'true');
  expect(slide.querySelector('aside')).toBeInTheDocument();
  fireEvent.click(document.querySelector('.task-list')!);
  finish();
  await waitFor(() => expect(slide).toHaveAttribute('aria-hidden', 'false'));
  expect(screen.getByRole('complementary')).toBeInTheDocument();
  fireEvent.click(slide.querySelector('aside .line button')!);
  await waitFor(() => expect(slide.querySelector('aside')).toBeNull());
});

it('opens the stage editor from blank space beside Add task and keeps task clicks separate', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  fireEvent.click(document.querySelector('aside .line button')!);
  expect(screen.queryByRole('complementary')).toBeNull();
  const add = screen.getByText('＋ Новая задача');
  fireEvent.click(add.parentElement!);
  expect(screen.getByLabelText('Срок этапа')).toBeVisible();
  const slide = document.querySelector('.editor-slide');
  expect(slide).toBeInTheDocument();
  expect(document.querySelector('.ticket')).toBeNull();
  fireEvent.click(add);
  expect(screen.getByLabelText('Статус')).toBeVisible();
  expect(document.querySelector('.editor-slide')).toBe(slide);
  fireEvent.click(add.parentElement!);
  expect(screen.getByLabelText('Срок этапа')).toBeVisible();
  fireEvent.click(screen.getByText('Новая задача'));
  expect(screen.getByLabelText('Статус')).toBeVisible();
});

it('allows dragging from the stage body while protecting the task controls', async () => {
  let flow: ReturnType<typeof useReactFlow>;
  function Probe() {
    flow = useReactFlow();
    return null;
  }
  render(
    <AppProviders>
      <Board />
      <Probe />
    </AppProviders>,
  );
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  await waitFor(() => expect(flow.getNodes()).toHaveLength(1));
  expect(flow!.getNodes()[0].dragHandle).toBeUndefined();
  for (const area of ['.grip', '.meter', '.task-list', '.frame footer']) {
    const element = document.querySelector(area);
    expect(element).toBeInTheDocument();
    expect(element!.closest('.nodrag')).toBeNull();
  }
  const add = screen.getByText('＋ Новая задача');
  expect(add).toHaveClass('nodrag');
  fireEvent.click(add);
  for (const control of [
    '.ticket input',
    '.sort',
    '.corner',
    '.grip button',
    '.frame .react-flow__handle',
  ]) {
    expect(document.querySelector(control)?.closest('.nodrag')).toBeTruthy();
  }
});
it('remembers the stages disclosure and keeps maps accessible', () => {
  const mount = () =>
    render(
      <AppProviders>
        <Board />
      </AppProviders>,
    );
  const view = mount();
  const toggle = () => screen.getByRole('button', { name: 'Этапы карты' });
  expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(screen.getByText('Готовые'));
  fireEvent.click(toggle());
  expect(screen.queryByRole('button', { name: 'Все' })).toBeNull();
  expect(document.querySelector('.map-entry')).toBeVisible();
  fireEvent.click(toggle());
  expect(screen.getByText('Готовые')).toHaveClass('on');
  fireEvent.click(toggle());
  view.unmount();
  mount();
  expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle());
  expect(screen.getByRole('button', { name: 'Все' })).toBeVisible();
});
it('creates stages and updates filters, progress and history', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  const click = (s: string) => fireEvent.click(screen.getByText(s));
  click('＋ Добавить этап');
  expect(document.querySelector('.react-flow__attribution')).toBeNull();
  expect(document.querySelector('.react-flow__minimap')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Название'), { target: { value: 'Подготовка' } });
  click('＋ Новая задача');
  fireEvent.change(screen.getByLabelText('Заметка'), { target: { value: 'Сверить сроки' } });
  expect(screen.getByLabelText('Заметка')).toHaveValue('Сверить сроки');
  expect(document.querySelector('.ticket')).not.toHaveTextContent('≡');
  expect(screen.getAllByText('0/1')).toHaveLength(2);
  fireEvent.click(screen.getByRole('checkbox', { hidden: true }));
  expect(screen.getAllByText('1/1')).toHaveLength(2);
  click('Готовые');
  fireEvent.change(screen.getByPlaceholderText('Карты, этапы, задачи…'), {
    target: { value: 'ПОДГ' },
  });
  expect(screen.queryByText('Нет подходящих карт')).toBeNull();
  fireEvent.click(screen.getByTitle('Отменить'));
  expect(screen.getByText('Нет подходящих карт')).toBeTruthy();
  fireEvent.click(screen.getByTitle('Повторить'));
  expect(screen.getAllByText('1/1')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Добавить этап' }));
  expect(screen.getByText('Нет подходящих карт')).toBeTruthy();
  click('Все');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText('Срок этапа'), { target: { value: '2026-10-23' } });
  fireEvent.change(screen.getByLabelText('Приоритет'), { target: { value: 'Высокий' } });
  expect(screen.getByText('Высокий приоритет')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Высокий приоритет' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Приоритет'), { target: { value: '' } });
  expect(screen.queryByRole('img', { name: 'Высокий приоритет' })).toBeNull();
  expect(screen.getByText(/до 23 окт/)).toBeTruthy();
});
it('confirms deletion from a row and restores the entire checklist on undo', async () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  const click = (label: string) => fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  fireEvent.click(screen.getByText('＋ Новая задача'));
  click('Добавить подзадачу · Новая задача');
  click('Удалить подзадачу · Новая подзадача');
  fireEvent.click(screen.getByText('Отмена'));
  expect(screen.getByText('Новая подзадача')).toBeInTheDocument();
  click('Удалить задачу · Новая задача');
  expect(screen.getByText(/все её подзадачи/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Удалить'));
  await waitFor(() => expect(screen.queryByText('Новая подзадача')).toBeNull());
  fireEvent.click(screen.getByTitle('Отменить'));
  expect(screen.getByText('Новая подзадача')).toBeInTheDocument();
});
it('tracks nested checklists without counting parents twice', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  const click = (s: string) => fireEvent.click(screen.getByText(s));
  click('＋ Добавить этап');
  click('＋ Новая задача');
  click('＋ Добавить подзадачу');
  fireEvent.change(screen.getByLabelText('Название'), { target: { value: 'Первый шаг' } });
  click('＋ Добавить подзадачу');
  fireEvent.click(screen.getByLabelText('Выполнено Первый шаг'));
  expect(screen.getByText('1/2')).toBeTruthy();
  expect(screen.getAllByText('0/1')).toHaveLength(2);
  fireEvent.click(screen.getByLabelText('Подзадачи · Новая задача'));
  expect(screen.queryByText('Первый шаг')).toBeNull();
  click('1/2');
  fireEvent.click(screen.getByLabelText('Выполнено Новая подзадача'));
  expect(screen.getByText('2/2')).toBeTruthy();
  expect(screen.getAllByText('1/1')).toHaveLength(2);
  fireEvent.click(screen.getByLabelText('Выполнено Новая задача'));
  expect(screen.getByText('0/2')).toBeTruthy();
  fireEvent.click(screen.getByTitle('Отменить'));
  expect(screen.getByText('2/2')).toBeTruthy();
});
it('shows per-map stage progress and moves the active marker when switching maps', () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.change(screen.getByLabelText('Название карты'), { target: { value: 'Остров' } });
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  fireEvent.click(screen.getByText('＋ Новая задача'));
  fireEvent.click(screen.getByLabelText('Выполнено Новая задача'));
  fireEvent.click(screen.getByTitle('Добавить карту'));
  const first = screen.getByTitle('Остров');
  expect(first).not.toHaveAttribute('aria-current');
  expect(first.querySelector('.map-ring')).toHaveAttribute(
    'aria-label',
    'Завершено этапов: 1 из 1',
  );
  expect(screen.getByRole('button', { name: /^Новая карта/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  fireEvent.click(first);
  expect(first).toHaveAttribute('aria-current', 'page');
  expect(
    screen.getByRole('button', { name: /^Новая карта/ }).querySelector('.map-ring'),
  ).toHaveAttribute('aria-label', 'Завершено этапов: 0 из 0');
});
it('confirms map deletion, keeps other maps and restores the last map with undo', async () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  fireEvent.change(screen.getByLabelText('Название карты'), { target: { value: 'Остров' } });
  fireEvent.click(screen.getByText('＋ Добавить этап'));
  fireEvent.click(screen.getByText('＋ Новая задача'));
  fireEvent.click(screen.getByText('＋ Добавить подзадачу'));
  fireEvent.click(screen.getByTitle('Добавить карту'));
  const remove = () => fireEvent.click(screen.getByLabelText('Удалить карту «Остров»'));
  remove();
  expect(screen.getByText(/Этапов — 1, задач — 1, подзадач — 1/)).toBeTruthy();
  fireEvent.click(screen.getByText('Отмена'));
  expect(screen.getByTitle('Остров')).toBeTruthy();
  remove();
  fireEvent.click(screen.getByText('Удалить карту'));
  await waitFor(() => expect(screen.queryByTitle('Остров')).toBeNull());
  expect(screen.getByLabelText('Название карты')).toHaveValue('Новая карта');
  fireEvent.click(screen.getByTitle('Отменить'));
  fireEvent.click(screen.getByTitle('Остров'));
  expect(screen.getByText('Новая подзадача')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Удалить карту «Новая карта»'));
  fireEvent.click(screen.getByText('Удалить карту'));
  await waitFor(() => expect(screen.getByText('1 карта')).toBeTruthy());
  fireEvent.keyDown(screen.getByRole('button', { name: 'Файл' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Удалить карту…' }));
  expect(await screen.findByText(/появится пустая карта/)).toBeTruthy();
  fireEvent.click(screen.getByText('Удалить карту'));
  await waitFor(() => expect(screen.getByText('С чего начнём?')).toBeTruthy());
  fireEvent.click(screen.getByTitle('Отменить'));
  expect(screen.getByText('Новая подзадача')).toBeTruthy();
});

it('keeps the same MCP session on the canvas until explicitly disconnected', async () => {
  render(
    <AppProviders>
      <Board />
    </AppProviders>,
  );
  vi.stubGlobal('isTauri', true);

  const call = vi.fn<(name: string, args: unknown) => Promise<unknown>>(async (name) => {
    if (name === 'mcp_path') return 'rosenzu-mcp.exe';
    if (name === 'mcp_open') return 49746;
    return null;
  });
  vi.stubGlobal('__TAURI_INTERNALS__', {
    invoke: (name: string, args: unknown) => call(name, args),
  });
  try {
    fireEvent.click(screen.getByTitle('Настройки'));
    fireEvent.click(screen.getByText('ИИ-агенты'));
    const read = screen.getByLabelText('Разрешить ИИ читать эту карту');
    await waitFor(() => expect(read).toBeEnabled());
    fireEvent.click(read);
    const plans = screen.getByLabelText('Принимать планы на проверку');
    await waitFor(() => expect(plans).toBeEnabled());
    fireEvent.click(plans);
    await waitFor(() => expect(plans).toBeChecked());
    fireEvent.click(screen.getByText('К настройкам'));
    expect(screen.getByText('Доступ открыт')).toBeVisible();
    const session = call.mock.calls.find(([name]) => name === 'mcp_open')![1] as { token: string };
    await waitFor(() => expect(call).toHaveBeenCalledWith('mcp_poll', { token: session.token }), {
      timeout: 2500,
    });
    fireEvent.click(screen.getByText('ИИ-агенты'));
    expect(screen.getByLabelText('Разрешить ИИ читать эту карту')).toBeChecked();
    expect(screen.getByLabelText('Принимать планы на проверку')).toBeChecked();
    expect(screen.getByLabelText('Локальный порт')).toHaveValue(49746);
    expect(call.mock.calls.filter(([name]) => name === 'mcp_open')).toHaveLength(1);
    expect(call.mock.calls.some(([name]) => name === 'mcp_close')).toBe(false);
    fireEvent.click(screen.getByText('К настройкам'));
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('MCP · 49746')).toBeVisible();
    call.mockClear();
    await waitFor(() => expect(call).toHaveBeenCalledWith('mcp_poll', { token: session.token }), {
      timeout: 2500,
    });
    fireEvent.click(screen.getByTitle('Настройки'));
    fireEvent.click(screen.getByText('ИИ-агенты'));
    expect(screen.getByLabelText('Разрешить ИИ читать эту карту')).toBeChecked();
    expect(screen.getByLabelText('Принимать планы на проверку')).toBeChecked();
    expect(screen.getByLabelText('Локальный порт')).toHaveValue(49746);
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(call.mock.calls.some(([name]) => name === 'mcp_close' || name === 'mcp_open')).toBe(
      false,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть доступ' }));
    await waitFor(() => expect(call).toHaveBeenCalledWith('mcp_close', { token: session.token }));
    expect(screen.queryByText('MCP · 49746')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

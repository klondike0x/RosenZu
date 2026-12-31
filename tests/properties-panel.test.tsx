import { beforeEach, describe, expect, it } from 'vitest';
import { setLanguage } from '@/i18n';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmProvider } from '@/components/confirm/confirm-provider';
import { PropertiesPanel } from '@/features/editing/PropertiesPanel';
import { resetRoadmapStore, useRoadmapStore } from '@/store/roadmapStore';

const store = () => useRoadmapStore.getState();

/** Two tasks in one milestone: one finished, one in progress. */
function seedDocument() {
  const milestoneId = store().addMilestone({ title: 'Запуск MVP', status: 'in_progress' });
  const login = store().addTask(milestoneId);
  const billing = store().addTask(milestoneId);
  store().updateTask(login, { title: 'Экран входа', progress: 100 });
  store().updateTask(billing, { title: 'Оплата', progress: 40 });
  return { milestoneId, login, billing };
}

function renderPanel() {
  return render(
    <ConfirmProvider>
      <PropertiesPanel />
    </ConfirmProvider>,
  );
}

beforeEach(() => {
  setLanguage('ru');
  resetRoadmapStore();
});

describe('PropertiesPanel', () => {
  it('stays hidden until something is selected', () => {
    renderPanel();
    expect(screen.queryByRole('heading', { name: 'Задача' })).not.toBeInTheDocument();
  });

  it('renames a task and records the whole edit as one undo step', async () => {
    const user = userEvent.setup();
    const { login } = seedDocument();
    act(() => store().setSelection({ kind: 'task', id: login }));
    renderPanel();

    const input = screen.getByLabelText('Название задачи');
    expect(input).toHaveValue('Экран входа');

    const stepsBefore = store().past.length;
    await user.clear(input);
    await user.type(input, 'Экран входа 2.0');

    expect(store().doc.tasks.find((task) => task.id === login)?.title).toBe('Экран входа 2.0');
    // Typing is a gesture: nothing is pushed while the field is focused.
    expect(store().past.length).toBe(stepsBefore);

    act(() => store().setSelection(null));

    expect(store().past.length).toBe(stepsBefore + 1);
    act(() => store().undo());
    expect(store().doc.tasks.find((task) => task.id === login)?.title).toBe('Экран входа');
  });

  it('updates the task progress and recomputes the milestone progress', async () => {
    const user = userEvent.setup();
    const { milestoneId, billing } = seedDocument();

    act(() => store().setSelection({ kind: 'milestone', id: milestoneId }));
    renderPanel();
    // (100 + 40) / 2 = 70
    expect(screen.getByRole('progressbar', { name: 'Прогресс этапа' })).toHaveAttribute(
      'aria-valuenow',
      '70',
    );
    expect(screen.getByText(/1 из 2 готово/)).toBeInTheDocument();

    act(() => store().setSelection({ kind: 'task', id: billing }));
    const progress = screen.getByLabelText('Прогресс');
    await user.clear(progress);
    await user.type(progress, '80');

    expect(store().doc.tasks.find((task) => task.id === billing)?.progress).toBe(80);

    act(() => store().setSelection({ kind: 'milestone', id: milestoneId }));
    expect(screen.getByRole('progressbar', { name: 'Прогресс этапа' })).toHaveAttribute(
      'aria-valuenow',
      '90',
    );
  });

  it('asks for confirmation before deleting a task', async () => {
    const user = userEvent.setup();
    const { login, billing } = seedDocument();
    act(() => store().setSelection({ kind: 'task', id: login }));
    renderPanel();

    await user.click(screen.getByRole('button', { name: 'Удалить задачу' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Удалить задачу «Экран входа»/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(store().doc.tasks).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Удалить задачу' }));
    const confirmDialog = await screen.findByRole('dialog');
    await user.click(within(confirmDialog).getByRole('button', { name: 'Удалить задачу' }));

    expect(store().doc.tasks.map((task) => task.id)).toEqual([billing]);
    expect(store().selection).toBeNull();
  });

  it('manages the checklist and derives the progress from it', async () => {
    const user = userEvent.setup();
    const { login } = seedDocument();
    act(() => store().setSelection({ kind: 'task', id: login }));
    renderPanel();

    // Without a checklist the progress stays a manual value.
    expect(screen.getByLabelText('Прогресс')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Добавить подзадачу' }));
    expect(store().doc.tasks.find((task) => task.id === login)?.subtasks).toHaveLength(1);

    // A checklist replaces the slider: the progress now follows the steps.
    expect(screen.queryByLabelText('Прогресс')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Прогресс задачи' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );

    await user.click(screen.getByRole('checkbox', { name: 'Подзадача «Новая подзадача»' }));
    expect(store().doc.tasks.find((task) => task.id === login)?.progress).toBe(100);

    const title = screen.getByLabelText('Название подзадачи 1');
    await user.clear(title);
    await user.type(title, 'Согласовать доступ');
    expect(store().doc.tasks.find((task) => task.id === login)?.subtasks?.[0]?.title).toBe(
      'Согласовать доступ',
    );

    await user.click(screen.getByRole('button', { name: 'Удалить подзадачу 1' }));
    expect(store().doc.tasks.find((task) => task.id === login)?.subtasks).toBeUndefined();
  });

  it('sets the task priority', async () => {
    const user = userEvent.setup();
    const { login } = seedDocument();
    act(() => store().setSelection({ kind: 'task', id: login }));
    renderPanel();

    await user.click(screen.getByLabelText('Приоритет задачи'));
    await user.click(await screen.findByRole('option', { name: 'Высокий приоритет' }));

    expect(store().doc.tasks.find((task) => task.id === login)?.priority).toBe('high');
  });

  it('warns how many tasks disappear with a milestone', async () => {
    const user = userEvent.setup();
    const { milestoneId } = seedDocument();
    act(() => store().setSelection({ kind: 'milestone', id: milestoneId }));
    renderPanel();

    await user.click(screen.getByRole('button', { name: 'Удалить этап' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Вместе с этапом удалятся 2 задачи/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Удалить этап' }));

    expect(store().doc.milestones).toHaveLength(0);
    expect(store().doc.tasks).toHaveLength(0);
  });
});

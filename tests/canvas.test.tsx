import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { ConfirmProvider } from '@/components/confirm/confirm-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { RoadmapCanvas } from '@/features/canvas/RoadmapCanvas';
import { resetRoadmapStore, useRoadmapStore } from '@/store/roadmapStore';

const store = () => useRoadmapStore.getState();

/** The canvas needs the same providers the application shell gives it. */
function renderCanvas() {
  return render(
    <TooltipProvider>
      <ConfirmProvider>
        <ReactFlowProvider>
          <RoadmapCanvas />
        </ReactFlowProvider>
      </ConfirmProvider>
    </TooltipProvider>,
  );
}

beforeEach(() => {
  resetRoadmapStore();
});

describe('RoadmapCanvas', () => {
  it('starts with the empty state and creates the first milestone from it', async () => {
    const user = userEvent.setup();
    renderCanvas();

    expect(screen.getByText('Нарисуйте первую дорожную карту')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Добавить этап' }));

    expect(store().doc.milestones).toHaveLength(1);
    expect(screen.queryByText('Нарисуйте первую дорожную карту')).not.toBeInTheDocument();
    expect(await screen.findByText('Новый этап')).toBeInTheDocument();
  });

  it('adds a task to the selected milestone and keeps it on the canvas', async () => {
    const user = userEvent.setup();
    const milestoneId = store().addMilestone({ title: 'Запуск MVP' });
    renderCanvas();

    await user.click(screen.getByRole('button', { name: 'Задача' }));

    expect(store().doc.tasks).toHaveLength(1);
    expect(store().doc.tasks[0]!.milestoneId).toBe(milestoneId);
    expect(await screen.findByText('Новая задача')).toBeInTheDocument();
  });

  it('shows the save status of the document', () => {
    renderCanvas();

    expect(screen.getByTestId('save-indicator')).toHaveTextContent('Локальный черновик');

    act(() => store().markSaving());
    expect(screen.getByTestId('save-indicator')).toHaveTextContent('Сохранение…');

    act(() => store().markSaved());
    expect(screen.getByTestId('save-indicator')).toHaveTextContent('Сохранено');
  });

  it('renders the task card like the reference: eyebrow, notes, progress, checklist and footer', () => {
    const milestoneId = store().addMilestone({
      title: 'Владелец',
      status: 'done',
      date: '2026-10-23',
    });
    const taskId = store().addTask(milestoneId);
    store().updateTask(taskId, {
      title: 'Аккаунт и ранние шаги',
      notes: 'Age check нужен за 2 дня до публикации.',
      priority: 'high',
    });
    store().addSubtask(taskId, 'Включить 2SV');

    renderCanvas();

    expect(screen.getByText('Аккаунт и ранние шаги')).toBeInTheDocument();
    expect(screen.getByText('Age check нужен за 2 дня до публикации.')).toBeInTheDocument();
    // The milestone title is shown twice: in the frame header and in the card eyebrow.
    expect(screen.getAllByText('Владелец').length).toBeGreaterThan(1);
    expect(screen.getByText('0 из 1')).toBeInTheDocument();
    expect(screen.getByText('Высокий приоритет')).toBeInTheDocument();
    expect(screen.getByText('до 23 окт.')).toBeInTheDocument();
  });

  it('marks a subtask from the card and recalculates the progress', async () => {
    const user = userEvent.setup();
    const milestoneId = store().addMilestone({ title: 'План' });
    const taskId = store().addTask(milestoneId);
    store().addSubtask(taskId, 'Включить 2SV');

    renderCanvas();

    await user.click(screen.getByLabelText('Включить 2SV'));

    expect(store().doc.tasks[0]!.subtasks?.[0]!.done).toBe(true);
    expect(store().doc.tasks[0]!.progress).toBe(100);
    expect(screen.getByText('1 из 1')).toBeInTheDocument();
  });

  it('adds a subtask from the card input', async () => {
    const user = userEvent.setup();
    const milestoneId = store().addMilestone({ title: 'План' });
    store().addTask(milestoneId);

    renderCanvas();

    await user.click(screen.getByText('Добавить подзадачу'));
    const input = screen.getByPlaceholderText('Новая подзадача');
    await user.type(input, 'Собрать требования{Enter}');

    expect(store().doc.tasks[0]!.subtasks?.map((subtask) => subtask.title)).toEqual([
      'Собрать требования',
    ]);
  });

  it('changes the milestone status from the card pill', async () => {
    const user = userEvent.setup();
    const milestoneId = store().addMilestone({ title: 'План', status: 'planned' });
    store().addTask(milestoneId);

    renderCanvas();

    await user.click(screen.getByLabelText('Статус этапа: Запланирован'));
    await user.click(await screen.findByRole('menuitem', { name: 'В работе' }));

    expect(store().doc.milestones[0]!.status).toBe('in_progress');
  });
});

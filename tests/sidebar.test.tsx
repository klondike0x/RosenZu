import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';
import { ConfirmProvider } from '@/components/confirm/confirm-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { filterMilestones } from '@/features/sidebar/milestone-filter';
import { WorkspaceSidebar } from '@/features/sidebar/WorkspaceSidebar';
import { resetRoadmapStore, useRoadmapStore } from '@/store/roadmapStore';

const store = () => useRoadmapStore.getState();

/** The sidebar needs the providers of the application shell, including React Flow. */
function renderSidebar() {
  return render(
    <TooltipProvider>
      <ConfirmProvider>
        <ReactFlowProvider>
          <WorkspaceSidebar onOpenHelp={() => {}} />
        </ReactFlowProvider>
      </ConfirmProvider>
    </TooltipProvider>,
  );
}

function seedMap() {
  const research = store().addMilestone({ title: 'Исследование', status: 'done' });
  const mvp = store().addMilestone({ title: 'Запуск MVP', status: 'in_progress' });
  store().addMilestone({ title: 'Публикация', status: 'planned' });

  const task = store().addTask(mvp);
  store().updateTask(task, { title: 'Собрать лендинг', priority: 'high' });
  const doneTask = store().addTask(mvp);
  store().updateTask(doneTask, { title: 'Согласовать тексты', progress: 100 });

  return { research, mvp };
}

beforeEach(() => {
  resetRoadmapStore();
});

describe('filterMilestones', () => {
  it('matches milestone and task titles and splits done from active work', () => {
    seedMap();
    const doc = store().doc;

    expect(filterMilestones(doc, 'лендинг', 'all').map((item) => item.title)).toEqual([
      'Запуск MVP',
    ]);
    expect(filterMilestones(doc, 'исслед', 'all').map((item) => item.title)).toEqual([
      'Исследование',
    ]);
    expect(filterMilestones(doc, '', 'done').map((item) => item.title)).toEqual(['Исследование']);
    expect(filterMilestones(doc, '', 'active').map((item) => item.title)).toEqual([
      'Запуск MVP',
      'Публикация',
    ]);
  });
});

describe('WorkspaceSidebar', () => {
  it('shows the open map, the milestone list with counters and the map summary', () => {
    seedMap();
    renderSidebar();

    expect(screen.getByPlaceholderText('Поиск по картам и этапам')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Дорожные карты' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Этапы карты' })).toBeInTheDocument();
    // The map title appears in the documents row and in the footer summary.
    expect(screen.getAllByText('Новая карта').length).toBeGreaterThan(1);
    expect(screen.getByText('3 этапа')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Исследование/ })).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
  });

  it('shows the deadline flag only when the milestone has a date', () => {
    const dated = store().addMilestone({ title: 'С датой', status: 'planned', date: '2027-01-15' });
    const undated = store().addMilestone({ title: 'Без даты', status: 'planned' });
    const datedTask = store().addTask(dated);
    store().updateTask(datedTask, { title: 'Срочно', priority: 'high' });
    const undatedTask = store().addTask(undated);
    store().updateTask(undatedTask, { title: 'Тоже срочно', priority: 'high' });

    renderSidebar();

    const datedFlag = screen.getByRole('button', { name: /С датой/ }).querySelector('.lucide-flag');
    expect(datedFlag).not.toBeNull();
    expect(datedFlag).toHaveClass('text-priority-high');
    expect(
      screen.getByRole('button', { name: /Без даты/ }).querySelector('.lucide-flag'),
    ).toBeNull();
  });

  it('filters the list by the search query', async () => {
    const user = userEvent.setup();
    seedMap();
    renderSidebar();

    await user.type(screen.getByPlaceholderText('Поиск по картам и этапам'), 'лендинг');

    expect(screen.getByRole('button', { name: /Запуск MVP/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Исследование/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Публикация/ })).not.toBeInTheDocument();
  });

  it('shows only finished milestones in the "Готовые" filter and resets it', async () => {
    const user = userEvent.setup();
    seedMap();
    renderSidebar();

    await user.click(screen.getByRole('button', { name: 'Готовые' }));

    expect(screen.getByRole('button', { name: /Исследование/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Запуск MVP/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Активные' }));

    expect(screen.queryByRole('button', { name: /Исследование/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Публикация/ })).toBeInTheDocument();
  });

  it('reports an empty result with a reset action', async () => {
    const user = userEvent.setup();
    seedMap();
    renderSidebar();

    await user.type(screen.getByPlaceholderText('Поиск по картам и этапам'), 'нет такого');

    expect(screen.getByText(/Ничего не найдено/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Сбросить' }));

    expect(screen.getByRole('button', { name: /Исследование/ })).toBeInTheDocument();
  });

  it('selects the milestone of the clicked row', async () => {
    const user = userEvent.setup();
    const { research } = seedMap();
    renderSidebar();

    await user.click(screen.getByRole('button', { name: /Исследование/ }));

    expect(store().selection).toEqual({ kind: 'milestone', id: research });
  });

  it('collapses the milestone list from the section header', async () => {
    const user = userEvent.setup();
    seedMap();
    renderSidebar();

    await user.click(screen.getByRole('button', { name: 'Свернуть этапы' }));

    expect(screen.queryByRole('button', { name: /Исследование/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Развернуть этапы' })).toBeInTheDocument();
  });
});

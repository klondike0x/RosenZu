import { useCallback } from 'react';
import { useConfirm } from '@/components/confirm/confirm-context';
import { toast } from '@/components/toast/toast-store';
import { pluralize } from '@/lib/format';
import { useRoadmapStore } from '@/store/roadmapStore';

const UNDO_HINT = 'Действие можно отменить: Ctrl+Z';

/** Deletion flows with a confirmation step, shared by the canvas, the panel and shortcuts. */
export function useDeleteActions() {
  const confirm = useConfirm();
  const doc = useRoadmapStore((state) => state.doc);
  const selection = useRoadmapStore((state) => state.selection);
  const removeMilestone = useRoadmapStore((state) => state.removeMilestone);
  const removeTask = useRoadmapStore((state) => state.removeTask);
  const removeLink = useRoadmapStore((state) => state.removeLink);

  const requestDeleteMilestone = useCallback(
    async (id: string) => {
      const milestone = doc.milestones.find((candidate) => candidate.id === id);
      if (!milestone) return;
      const taskCount = doc.tasks.filter((task) => task.milestoneId === id).length;
      const approved = await confirm({
        title: `Удалить этап «${milestone.title || 'Без названия'}»?`,
        description:
          taskCount > 0
            ? `Вместе с этапом удалятся ${taskCount} ${pluralize(taskCount, ['задача', 'задачи', 'задач'])} и все связи с ними.`
            : 'Этап пуст: задачи и связи не пострадают.',
        confirmLabel: 'Удалить этап',
      });
      if (!approved) return;
      removeMilestone(id);
      toast.info('Этап удалён', UNDO_HINT);
    },
    [confirm, doc.milestones, doc.tasks, removeMilestone],
  );

  const requestDeleteTask = useCallback(
    async (id: string) => {
      const task = doc.tasks.find((candidate) => candidate.id === id);
      if (!task) return;
      const approved = await confirm({
        title: `Удалить задачу «${task.title || 'Без названия'}»?`,
        description: 'Связи этой задачи тоже будут удалены.',
        confirmLabel: 'Удалить задачу',
      });
      if (!approved) return;
      removeTask(id);
      toast.info('Задача удалена', UNDO_HINT);
    },
    [confirm, doc.tasks, removeTask],
  );

  const requestDeleteLink = useCallback(
    (id: string) => {
      removeLink(id);
      toast.info('Связь удалена', UNDO_HINT);
    },
    [removeLink],
  );

  const requestDeleteSelection = useCallback(async () => {
    if (!selection) return;
    if (selection.kind === 'milestone') await requestDeleteMilestone(selection.id);
    else if (selection.kind === 'task') await requestDeleteTask(selection.id);
    else requestDeleteLink(selection.id);
  }, [requestDeleteLink, requestDeleteMilestone, requestDeleteTask, selection]);

  return {
    requestDeleteMilestone,
    requestDeleteTask,
    requestDeleteLink,
    requestDeleteSelection,
  };
}

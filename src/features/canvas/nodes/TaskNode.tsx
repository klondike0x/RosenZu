import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { TaskFlowNode } from '../graph';
import { TaskCard } from './TaskCard';
import { useDeleteActions } from '@/features/editing/use-delete-actions';
import { useRoadmapStore } from '@/store/roadmapStore';

/** React Flow adapter for the task card: adds link handles and wires the card actions. */
export const TaskNode = memo(function TaskNode({ data, selected }: NodeProps<TaskFlowNode>) {
  const { requestDeleteTask } = useDeleteActions();
  const addSubtask = useRoadmapStore((state) => state.addSubtask);
  const updateSubtask = useRoadmapStore((state) => state.updateSubtask);
  const removeSubtask = useRoadmapStore((state) => state.removeSubtask);
  const setSubtaskOrder = useRoadmapStore((state) => state.setSubtaskOrder);
  const updateMilestone = useRoadmapStore((state) => state.updateMilestone);

  return (
    <div className="relative h-full w-full">
      <TaskCard
        task={data.task}
        milestone={data.milestone}
        selected={Boolean(selected)}
        onDelete={() => {
          void requestDeleteTask(data.task.id);
        }}
        onAddSubtask={(title) => {
          addSubtask(data.task.id, title);
        }}
        onToggleSubtask={(id) => {
          const subtask = data.task.subtasks?.find((candidate) => candidate.id === id);
          if (subtask) updateSubtask(data.task.id, id, { done: !subtask.done });
        }}
        onRemoveSubtask={(id) => {
          removeSubtask(data.task.id, id);
        }}
        onReorderSubtasks={(ids) => {
          setSubtaskOrder(data.task.id, ids);
        }}
        onStatusChange={(status) => {
          if (data.milestone) updateMilestone(data.milestone.id, { status });
        }}
      />
      <Handle
        type="target"
        position={Position.Left}
        aria-label="Вход связи"
        className="-left-1.5 size-2.5"
      />
      <Handle
        type="source"
        position={Position.Right}
        aria-label="Выход связи"
        className="-right-1.5 size-2.5"
      />
    </div>
  );
});

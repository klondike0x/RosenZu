import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { MilestoneFlowNode } from '../graph';
import { MilestoneFrameCard } from './MilestoneFrameCard';
import { useRoadmapStore } from '@/store/roadmapStore';
import { useDeleteActions } from '@/features/editing/use-delete-actions';

/** React Flow adapter for the milestone frame: drag, selection and actions. */
export const MilestoneNode = memo(function MilestoneNode({
  data,
  selected,
}: NodeProps<MilestoneFlowNode>) {
  const addTask = useRoadmapStore((state) => state.addTask);
  const { requestDeleteMilestone } = useDeleteActions();

  return (
    <MilestoneFrameCard
      milestone={data.milestone}
      progress={data.progress}
      taskCount={data.taskCount}
      doneCount={data.doneCount}
      selected={Boolean(selected)}
      onAddTask={() => addTask(data.milestone.id)}
      onDelete={() => {
        void requestDeleteMilestone(data.milestone.id);
      }}
    />
  );
});

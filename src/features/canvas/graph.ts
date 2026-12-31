import type { Edge, Node } from '@xyflow/react';
import { averageProgress, tasksOfMilestone } from '@/features/file/progress';
import type { Link, Milestone, RoadmapDocument, Task } from '@/features/file/schema';
import type { Selection } from '@/store/roadmapStore';
import { computeMilestoneFrames, taskCardHeight, TASK_WIDTH } from './layout';

/**
 * Translation layer between the document model and React Flow.
 * Nodes are derived from the document on every change, so the canvas never owns state.
 */

export type MilestoneNodeData = {
  milestone: Milestone;
  progress: number;
  taskCount: number;
  doneCount: number;
};

export type TaskNodeData = {
  task: Task;
  /** The milestone supplies the card eyebrow, the status pill, the date and the priority row. */
  milestone: Milestone | null;
};

export type MilestoneFlowNode = Node<MilestoneNodeData, 'milestone'>;
export type TaskFlowNode = Node<TaskNodeData, 'task'>;
export type RoadmapFlowNode = MilestoneFlowNode | TaskFlowNode;

export type LinkEdgeData = {
  link: Link;
};

export type RoadmapFlowEdge = Edge<LinkEdgeData>;

export function buildNodes(doc: RoadmapDocument, selection: Selection): RoadmapFlowNode[] {
  const milestonesById = new Map(doc.milestones.map((milestone) => [milestone.id, milestone]));
  const nodes: RoadmapFlowNode[] = [];

  for (const frame of computeMilestoneFrames(doc)) {
    const milestone = milestonesById.get(frame.milestoneId);
    if (!milestone) continue;
    const tasks = tasksOfMilestone(doc, milestone.id);

    nodes.push({
      id: milestone.id,
      type: 'milestone',
      position: { x: frame.x, y: frame.y },
      data: {
        milestone,
        progress: averageProgress(tasks.map((task) => task.progress)),
        taskCount: tasks.length,
        doneCount: tasks.filter((task) => task.progress >= 100).length,
      },
      style: { width: frame.width, height: frame.height },
      draggable: true,
      selectable: true,
      zIndex: 0,
      selected: selection?.kind === 'milestone' && selection.id === milestone.id,
    });
  }

  for (const task of doc.tasks) {
    const milestone = milestonesById.get(task.milestoneId);
    nodes.push({
      id: task.id,
      type: 'task',
      position: { x: task.x, y: task.y },
      data: {
        task,
        milestone: milestone ?? null,
      },
      style: { width: TASK_WIDTH, height: taskCardHeight(task) },
      draggable: true,
      selectable: true,
      zIndex: 10,
      selected: selection?.kind === 'task' && selection.id === task.id,
    });
  }

  return nodes;
}

export function buildEdges(doc: RoadmapDocument, selection: Selection): RoadmapFlowEdge[] {
  return doc.links.map((link) => ({
    id: link.id,
    source: link.from,
    target: link.to,
    // The curve and its arrow head are drawn by `LinkEdge`, so the edge only carries the model.
    type: 'link',
    zIndex: 5,
    selected: selection?.kind === 'link' && selection.id === link.id,
    interactionWidth: 24,
    data: { link },
  }));
}

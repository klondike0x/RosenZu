import { useCallback, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  MiniMap,
  Panel,
  ReactFlow,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type EdgeTypes,
  type NodeChange,
  type NodeMouseHandler,
  type NodeTypes,
} from '@xyflow/react';
import { ListPlus, Maximize2, Plus, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from '@/components/toast/toast-store';
import { useRoadmapStore } from '@/store/roadmapStore';
import { buildEdges, buildNodes, type RoadmapFlowEdge, type RoadmapFlowNode } from './graph';
import { LinkEdge } from './edges/LinkEdge';
import { GRID_SIZE } from './layout';
import { MilestoneNode } from './nodes/MilestoneNode';
import { TaskNode } from './nodes/TaskNode';
import { EmptyState } from './EmptyState';
import { SaveIndicator } from './SaveIndicator';

const NODE_TYPES = {
  milestone: MilestoneNode,
  task: TaskNode,
} as unknown as NodeTypes;

const EDGE_TYPES = {
  link: LinkEdge,
} as unknown as EdgeTypes;

export function RoadmapCanvas() {
  const doc = useRoadmapStore((state) => state.doc);
  const selection = useRoadmapStore((state) => state.selection);
  const setSelection = useRoadmapStore((state) => state.setSelection);
  const addMilestone = useRoadmapStore((state) => state.addMilestone);
  const addTask = useRoadmapStore((state) => state.addTask);
  const addLink = useRoadmapStore((state) => state.addLink);
  const setTaskPosition = useRoadmapStore((state) => state.setTaskPosition);
  const moveMilestoneTasks = useRoadmapStore((state) => state.moveMilestoneTasks);
  const beginGesture = useRoadmapStore((state) => state.beginGesture);
  const endGesture = useRoadmapStore((state) => state.endGesture);
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  const nodes = useMemo(() => buildNodes(doc, selection), [doc, selection]);
  const edges = useMemo(() => buildEdges(doc, selection), [doc, selection]);

  const targetMilestoneId = useMemo(() => {
    if (selection?.kind === 'milestone') return selection.id;
    if (selection?.kind === 'task') {
      return doc.tasks.find((task) => task.id === selection.id)?.milestoneId ?? null;
    }
    return doc.milestones[0]?.id ?? null;
  }, [doc.milestones, doc.tasks, selection]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<RoadmapFlowNode>[]) => {
      const byId = new Map(nodes.map((node) => [node.id, node]));
      for (const change of changes) {
        if (change.type !== 'position' || !change.position) continue;
        const node = byId.get(change.id);
        if (!node) continue;

        if (node.type === 'milestone') {
          // The frame has no stored position: moving it shifts its tasks.
          const dx = change.position.x - node.position.x;
          const dy = change.position.y - node.position.y;
          if (dx !== 0 || dy !== 0) moveMilestoneTasks(change.id, dx, dy);
        } else {
          setTaskPosition(change.id, change.position.x, change.position.y);
        }
      }
    },
    [moveMilestoneTasks, nodes, setTaskPosition],
  );

  // Selection and removal are owned by the store, so React Flow changes are not applied.
  const handleEdgesChange = useCallback((_changes: EdgeChange<RoadmapFlowEdge>[]) => {}, []);

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const result = addLink(connection.source, connection.target);
      if (!result.ok) {
        toast.error('Связь не создана', result.error);
      }
    },
    [addLink],
  );

  const handleNodeClick: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      setSelection(
        node.type === 'milestone'
          ? { kind: 'milestone', id: node.id }
          : { kind: 'task', id: node.id },
      );
    },
    [setSelection],
  );

  const handleEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: RoadmapFlowEdge) => {
      setSelection({ kind: 'link', id: edge.id });
    },
    [setSelection],
  );

  const handleAddMilestone = useCallback(() => {
    addMilestone();
  }, [addMilestone]);

  const handleAddTask = useCallback(() => {
    if (!targetMilestoneId) {
      toast.info('Сначала создайте этап', 'Задачи живут внутри этапа.');
      return;
    }
    addTask(targetMilestoneId);
  }, [addTask, targetMilestoneId]);

  return (
    <div className="relative h-full w-full" data-testid="roadmap-canvas">
      <ReactFlow<RoadmapFlowNode, RoadmapFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={() => setSelection(null)}
        onNodeDragStart={() => beginGesture()}
        onNodeDragStop={() => endGesture()}
        fitView
        fitViewOptions={{ padding: 0.28, minZoom: 0.5, maxZoom: 1 }}
        minZoom={0.2}
        maxZoom={1.8}
        snapToGrid
        snapGrid={[GRID_SIZE, GRID_SIZE]}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        panOnScroll={false}
        connectionLineType={ConnectionLineType.Bezier}
        connectionLineStyle={{ stroke: 'hsl(var(--link))', strokeWidth: 1.75 }}
        proOptions={{ hideAttribution: true }}
        className="bg-canvas"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.2}
          color="hsl(var(--grid-dot))"
        />

        <Panel
          position="top-left"
          className="!m-3 flex items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-card backdrop-blur"
        >
          <Button variant="ghost" size="sm" onClick={handleAddMilestone}>
            <Plus />
            <span className="hidden sm:inline">Этап</span>
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleAddTask}
                disabled={!targetMilestoneId}
              >
                <ListPlus />
                <span className="hidden sm:inline">Задача</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {targetMilestoneId
                ? 'Добавить задачу в выбранный этап'
                : 'Сначала создайте этап — задачи живут внутри этапа'}
            </TooltipContent>
          </Tooltip>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  void zoomOut({ duration: 200 });
                }}
                aria-label="Уменьшить масштаб"
              >
                <ZoomOut />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Уменьшить масштаб</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  void zoomIn({ duration: 200 });
                }}
                aria-label="Увеличить масштаб"
              >
                <ZoomIn />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Увеличить масштаб</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  void fitView({ padding: 0.24, duration: 320 });
                }}
                aria-label="Показать всю карту"
              >
                <Maximize2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Показать всю карту</TooltipContent>
          </Tooltip>
        </Panel>

        <MiniMap
          className="!bottom-3 !right-3 hidden sm:block"
          pannable
          zoomable
          nodeStrokeWidth={3}
          maskColor="hsl(var(--canvas) / 0.75)"
          nodeColor={(node) =>
            node.type === 'milestone' ? 'hsl(var(--muted))' : 'hsl(var(--primary))'
          }
        />
        <SaveIndicator />
      </ReactFlow>

      {doc.milestones.length === 0 ? <EmptyState onAddMilestone={handleAddMilestone} /> : null}
    </div>
  );
}

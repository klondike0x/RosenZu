import { BaseEdge, type EdgeProps } from '@xyflow/react';
import type { RoadmapFlowEdge } from '../graph';
import { arrowPath, linkShape } from './link-geometry';

/**
 * Link between two task cards: a light smooth curve with a small arrow head, drawn on the
 * near-black canvas as in the reference. The head is part of the edge instead of a marker so
 * it can follow the curve and stay slim and rounded.
 */
export function LinkEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  interactionWidth,
  style,
}: EdgeProps<RoadmapFlowEdge>) {
  const { path, angle } = linkShape({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const color = selected ? 'hsl(var(--link-active))' : 'hsl(var(--link))';
  const width = selected ? 2.25 : 1.75;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={interactionWidth ?? 24}
        style={{
          ...style,
          stroke: color,
          strokeWidth: width,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      />
      <path
        d={arrowPath({ x: targetX, y: targetY }, angle)}
        fill={color}
        stroke={color}
        strokeWidth={0.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="react-flow__edge-arrow"
      />
    </>
  );
}

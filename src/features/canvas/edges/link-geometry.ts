import { Position } from '@xyflow/react';

/**
 * Geometry of a link between two cards.
 *
 * The curve is the same cubic Bézier React Flow builds for `getBezierPath`, but computed here
 * as well: the arrow head has to follow the direction the curve arrives with, and that
 * direction is not exposed by the path helper (only the path string is). Keeping both the path
 * and the head in one place makes them impossible to disagree.
 */

/** React Flow default: a straight run gives an S-curve, a backwards link a wider loop. */
const CURVATURE = 0.25;

/** Length of the arrow head along the curve, in canvas units. */
export const ARROW_LENGTH = 11;

/** Half width of the arrow head: a slim head, as in the reference. */
export const ARROW_HALF_WIDTH = 5;

/** The head stops this far from the card edge, so it never hides under the border. */
export const ARROW_GAP = 1;

export interface Point {
  x: number;
  y: number;
}

export interface LinkShapeInput {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
}

export interface LinkShape {
  /** SVG path of the curve, from the source handle to the target handle. */
  path: string;
  /** Direction of the curve at its end, in radians. */
  angle: number;
}

function controlOffset(distance: number): number {
  return distance >= 0 ? 0.5 * distance : CURVATURE * 25 * Math.sqrt(-distance);
}

/** Control point of a cubic Bézier that leaves the anchor in the direction of its handle. */
function controlPoint(anchor: Point, other: Point, position: Position): Point {
  switch (position) {
    case Position.Left:
      return { x: anchor.x - controlOffset(anchor.x - other.x), y: anchor.y };
    case Position.Right:
      return { x: anchor.x + controlOffset(other.x - anchor.x), y: anchor.y };
    case Position.Top:
      return { x: anchor.x, y: anchor.y - controlOffset(anchor.y - other.y) };
    case Position.Bottom:
      return { x: anchor.x, y: anchor.y + controlOffset(other.y - anchor.y) };
    default:
      return { x: anchor.x, y: anchor.y };
  }
}

export function linkShape({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
}: LinkShapeInput): LinkShape {
  const start = controlPoint(
    { x: sourceX, y: sourceY },
    { x: targetX, y: targetY },
    sourcePosition,
  );
  const end = controlPoint({ x: targetX, y: targetY }, { x: sourceX, y: sourceY }, targetPosition);

  return {
    path: `M ${sourceX},${sourceY} C ${start.x},${start.y} ${end.x},${end.y} ${targetX},${targetY}`,
    angle: Math.atan2(targetY - end.y, targetX - end.x),
  };
}

/** Filled head of the arrow: a slim triangle whose tip points along the curve. */
export function arrowPath(end: Point, angle: number): string {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const tipX = end.x - cos * ARROW_GAP;
  const tipY = end.y - sin * ARROW_GAP;
  const baseX = tipX - cos * ARROW_LENGTH;
  const baseY = tipY - sin * ARROW_LENGTH;

  const normalX = -sin * ARROW_HALF_WIDTH;
  const normalY = cos * ARROW_HALF_WIDTH;

  return [
    `M ${tipX},${tipY}`,
    `L ${baseX + normalX},${baseY + normalY}`,
    `L ${baseX - normalX},${baseY - normalY}`,
    'Z',
  ].join(' ');
}

import { describe, expect, it } from 'vitest';
import { Position } from '@xyflow/react';
import {
  ARROW_GAP,
  ARROW_HALF_WIDTH,
  ARROW_LENGTH,
  arrowPath,
  linkShape,
} from '@/features/canvas/edges/link-geometry';

const BEZIER =
  /^M (-?[\d.]+),(-?[\d.]+) C (-?[\d.]+),(-?[\d.]+) (-?[\d.]+),(-?[\d.]+) (-?[\d.]+),(-?[\d.]+)$/;

const ARROW = /^M (-?[\d.]+),(-?[\d.]+) L (-?[\d.]+),(-?[\d.]+) L (-?[\d.]+),(-?[\d.]+) Z$/;

function numbers(path: string): number[] {
  const match = BEZIER.exec(path);
  if (!match) throw new Error(`unexpected path: ${path}`);
  return match.slice(1).map(Number) as number[];
}

function arrowNumbers(path: string): number[] {
  const match = ARROW.exec(path);
  if (!match) throw new Error(`unexpected arrow: ${path}`);
  return match.slice(1).map(Number) as number[];
}

describe('linkShape', () => {
  it('draws a cubic bezier between the two handles', () => {
    const shape = linkShape({
      sourceX: 0,
      sourceY: 0,
      targetX: 200,
      targetY: 120,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    });

    const [startX, startY, , , , , endX, endY] = numbers(shape.path);
    expect([startX, startY]).toEqual([0, 0]);
    expect([endX, endY]).toEqual([200, 120]);
  });

  it('arrives at the left handle horizontally, so the head points right', () => {
    const shape = linkShape({
      sourceX: 0,
      sourceY: 0,
      targetX: 200,
      targetY: 120,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    });

    expect(shape.angle).toBeCloseTo(0, 5);
  });

  it('keeps a backwards link smooth instead of folding it', () => {
    const shape = linkShape({
      sourceX: 200,
      sourceY: 0,
      targetX: 0,
      targetY: 120,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    });

    const [, , , , controlX] = numbers(shape.path);
    // The target control point stays left of the target, so the curve loops without a kink.
    expect(controlX).toBeLessThan(0);
    expect(shape.angle).toBeCloseTo(0, 5);
  });
});

describe('arrowPath', () => {
  it('points the head along the curve and stops short of the card edge', () => {
    const [tipX, tipY, rightX, rightY, leftX, leftY] = arrowNumbers(
      arrowPath({ x: 100, y: 50 }, 0),
    );

    expect(tipX).toBeCloseTo(100 - ARROW_GAP, 5);
    expect(tipY).toBeCloseTo(50, 5);
    expect(rightX).toBeCloseTo(100 - ARROW_GAP - ARROW_LENGTH, 5);
    expect(rightY).toBeCloseTo(50 + ARROW_HALF_WIDTH, 5);
    expect(leftX).toBeCloseTo(100 - ARROW_GAP - ARROW_LENGTH, 5);
    expect(leftY).toBeCloseTo(50 - ARROW_HALF_WIDTH, 5);
  });

  it('rotates with the curve direction', () => {
    const [tipX, tipY] = arrowNumbers(arrowPath({ x: 10, y: 10 }, Math.PI / 2));

    expect(tipX).toBeCloseTo(10, 5);
    // Downwards: the tip sits above the endpoint, because the arrow arrives from there.
    expect(tipY).toBeCloseTo(10 - ARROW_GAP, 5);
  });
});

import { it, expect } from 'vitest';
import { rotateMark, resizeMark, markBounds, redirect, portInsets } from '@/marks';
import { wirePath } from '@/routes';

const rect = { id: 'a', kind: '2', content: '', x: 10, y: 20, w: 200, h: 100 };
it('rotates about the center and resizes along the rotated axes', () => {
  const m = rotateMark(rect, 90);
  expect(m.x).toBeCloseTo(60);
  expect(m.y).toBeCloseTo(-30);
  const n = resizeMark(m, 'se', -15, 45);
  expect(n.w).toBeCloseTo(245);
  expect(n.h).toBeCloseTo(115);
  expect(n.x + markBounds(n).width).toBeCloseTo(160);
  expect(n.y).toBeCloseTo(-30);
});
it('attaches the line to the contour of a rotated diamond', () => {
  const m = rotateMark({ ...rect, kind: '3' }, 45);
  const box = { ...m, ...markBounds(m), inset: portInsets(m) };
  const path = wirePath({ source: 'a', target: 'b', from: 'right', to: 'left', dashed: true }, [
    box,
    { id: 'b', x: 400, y: 20, width: 100, height: 100 },
  ]);
  expect(Number(path.slice(1).split(' ')[0])).toBeCloseTo(110 + (Math.SQRT2 * 100) / 3 + 2);
});
it('rebuilds arrow tips and preserves styling and identity when reversing', () => {
  const arrow = { ...rect, kind: '5', dashed: true, stroke: '#ff0000' };
  const m = redirect(arrow, [
    { x: 100, y: 50 },
    { x: 0, y: 50 },
  ]);
  expect(m).toMatchObject({ id: 'a', x: 0, y: 50, dashed: true, stroke: '#ff0000' });
  expect(m.content.startsWith('100,0 0,0 ')).toBe(true);
});

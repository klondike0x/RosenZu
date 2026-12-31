import { it, expect } from 'vitest';
import { route, clear, combine, sides, wirePath, type Wire } from '@/routes';
const a = { id: 'a', x: 0.33, y: 0, width: 140, height: 90 };
const b = { ...a, id: 'b', x: 620.27 };
const block = { id: 'c', x: 230, y: -85, width: 270, height: 260 };
const wire: Wire = { source: 'a', target: 'b', from: 'right', to: 'left', dashed: true };
it('detours around a stage on all pairs of attachment sides', () => {
  for (const from of sides)
    for (const to of sides) {
      const obstacles = [a, b, block];
      const path = route({ ...wire, from, to }, obstacles);
      expect(path.length).toBeGreaterThan(2);
      const svg = wirePath({ ...wire, from, to }, obstacles);
      expect(svg).toContain(' C');
      expect(svg).not.toContain('NaN');
      for (let i = 1; i < path.length; i++) {
        const u = path[i - 1],
          v = path[i];
        expect(u.x === v.x || u.y === v.y).toBe(true);
        expect(clear(u, v, obstacles)).toBe(true);
      }
    }
});
it('reacts to moving obstacles, expanded stages and unavailable ports', () => {
  expect(route(wire, [a, b, { ...block, y: 130 }])).toHaveLength(2);
  expect(route(wire, [a, b, block]).length).toBeGreaterThan(2);
  expect(route(wire, [a, b, { ...block, x: 100 }])).toEqual([]);
});
it('overrides, hides and restores sequential connections without duplicating them', () => {
  const custom = { ...wire, auto: true };
  expect(combine(['a', 'b'], [custom])).toEqual([custom]);
  expect(combine(['a', 'b'], [{ ...custom, hidden: true }])).toEqual([]);
  expect(combine(['a', 'b'], [])).toHaveLength(1);
  expect(combine(['a', 'c', 'b'], [wire])).toHaveLength(3);
});
it('uses a single continuous S-curve across a narrow gap and a large vertical offset', () => {
  const d = { ...b, x: 250.33, y: -520 };
  const path = wirePath(wire, [a, d]);
  expect(path.match(/C/g)).toHaveLength(1);
  expect(path).not.toContain('L');
  expect(path).toBe(wirePath({ ...wire, dashed: false }, [a, d]));
});

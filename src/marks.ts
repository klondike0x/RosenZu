import type { XYPosition } from '@xyflow/react';
import {
  Hand,
  MousePointer2,
  Square,
  Diamond,
  Circle,
  ArrowUpRight,
  MoveRight,
  Pencil,
  Type,
  ImagePlus,
  Eraser,
  SquarePlus,
} from 'lucide-react';
export const tools = [
  ['H', 'Панорама', Hand],
  ['1', 'Выделение', MousePointer2],
  ['2', 'Прямоугольник', Square],
  ['3', 'Ромб', Diamond],
  ['4', 'Овал', Circle],
  ['5', 'Указатель без привязки', ArrowUpRight],
  ['6', 'Пунктирная связь · протяните от точки к точке', MoveRight],
  ['7', 'Карандаш', Pencil],
  ['8', 'Текст', Type],
  ['9', 'Изображение', ImagePlus],
  ['0', 'Стереть пометку', Eraser],
  ['S', 'Добавить этап', SquarePlus],
] as const;
export type Mark = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: string;
  content: string;
  label?: string;
  rotation?: number;
  stroke?: string;
  fill?: string;
  weight?: number;
  dashed?: boolean;
};
function turn(x: number, y: number, degrees: number) {
  const rad = (degrees * Math.PI) / 180;
  return { x: x * Math.cos(rad) - y * Math.sin(rad), y: x * Math.sin(rad) + y * Math.cos(rad) };
}
export function markBounds(m: Mark) {
  const a = turn(m.w, 0, m.rotation ?? 0),
    b = turn(0, m.h, m.rotation ?? 0);
  return { width: Math.abs(a.x) + Math.abs(b.x), height: Math.abs(a.y) + Math.abs(b.y) };
}
// Distance from the bounding box to the contour along each central axis.
export function portInsets(m: Mark) {
  const { width, height } = markBounds(m);
  const radius = (x: number, y: number) => {
    const p = turn(x, y, -(m.rotation ?? 0));
    const a = Math.abs(p.x) / m.w,
      b = Math.abs(p.y) / m.h;
    return 0.5 / (m.kind === '3' ? a + b : m.kind === '4' ? Math.hypot(a, b) : Math.max(a, b));
  };
  const dx = Math.max(0, width / 2 - radius(1, 0)),
    dy = Math.max(0, height / 2 - radius(0, 1));
  return { left: dx, right: dx, top: dy, bottom: dy };
}
function centered(m: Mark, next: Mark, offset = { x: 0, y: 0 }) {
  const before = markBounds(m),
    after = markBounds(next);
  return {
    ...next,
    x: m.x + (before.width - after.width) / 2 + offset.x,
    y: m.y + (before.height - after.height) / 2 + offset.y,
  };
}
export function rotateMark(m: Mark, degrees: number) {
  return centered(m, { ...m, rotation: ((degrees % 360) + 360) % 360 });
}
export function resizeMark(m: Mark, corner: string, dx: number, dy: number) {
  const angle = m.rotation ?? 0,
    delta = turn(dx, dy, -angle);
  const sx = corner.includes('w') ? -1 : 1,
    sy = corner.includes('n') ? -1 : 1;
  const w = Math.max(36, m.w + sx * delta.x),
    h = Math.max(28, m.h + sy * delta.y);
  return centered(m, { ...m, w, h }, turn((sx * (w - m.w)) / 2, (sy * (h - m.h)) / 2, angle));
}
export function ends(m: Mark) {
  return m.content
    .split(' ')
    .slice(0, 2)
    .map((pair) => {
      const [x, y] = pair.split(',').map(Number);
      return { x: x + m.x, y: y + m.y };
    });
}
export function redirect(m: Mark, [a, b]: XYPosition[]) {
  if (Math.hypot(a.x - b.x, a.y - b.y) < 8) return m;
  return { ...m, ...draw('5', [a, b]), id: m.id };
}
export function draw(kind: string, points: XYPosition[]): Mark {
  const a = points[0],
    b = points[points.length - 1];
  const coords = kind === '7' ? points : [a, b];
  const x = Math.min(...coords.map((p) => p.x)),
    y = Math.min(...coords.map((p) => p.y));
  const w = Math.max(8, ...coords.map((p) => p.x - x)),
    h = Math.max(8, ...coords.map((p) => p.y - y));
  if (kind === '5') {
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const tip = (d: number) => ({
      x: b.x - 15 * Math.cos(angle + d),
      y: b.y - 15 * Math.sin(angle + d),
    });
    coords.push(tip(0.52), b, tip(-0.52));
  }
  return {
    id: 'draft',
    kind,
    x,
    y,
    w,
    h,
    content: coords.map((p) => p.x - x + ',' + (p.y - y)).join(' '),
  };
}

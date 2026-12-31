export type Point = { x: number; y: number };
export type Box = Point & {
  id: string;
  width: number;
  height: number;
  inset?: Record<Side, number>;
};
export const sides = ['top', 'right', 'bottom', 'left'] as const;
export type Side = (typeof sides)[number];
export type Wire = {
  source: string;
  target: string;
  from: Side;
  to: Side;
  dashed: boolean;
  hidden?: boolean;
  auto?: boolean;
};
export const wireId = (w: Pick<Wire, 'source' | 'target'>) =>
  encodeURIComponent(JSON.stringify([w.source, w.target]));
export function combine(stages: string[], saved: Wire[]) {
  const automatic = stages.slice(1).map((target, i): Wire => ({
    source: stages[i],
    target,
    from: 'right',
    to: 'left',
    dashed: false,
    auto: true,
  }));
  const byId = new Map(automatic.map((w) => [wireId(w), w]));
  for (const w of saved) if (!w.auto || byId.has(wireId(w))) byId.set(wireId(w), w);
  return [...byId.values()].filter((w) => !w.hidden);
}
const length = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function port(b: Box, s: Side, pad: number): Point {
  return {
    x: s === 'left' ? b.x - pad : s === 'right' ? b.x + b.width + pad : b.x + b.width / 2,
    y: s === 'top' ? b.y - pad : s === 'bottom' ? b.y + b.height + pad : b.y + b.height / 2,
  };
}
export function clear(a: Point, b: Point, boxes: Box[]) {
  return boxes.every(
    (r) =>
      Math.max(a.x, b.x) <= r.x + 1e-7 ||
      Math.min(a.x, b.x) >= r.x + r.width - 1e-7 ||
      Math.max(a.y, b.y) <= r.y + 1e-7 ||
      Math.min(a.y, b.y) >= r.y + r.height - 1e-7,
  );
}
function simplify(points: Point[]) {
  const out: Point[] = [];
  for (const p of points) {
    const b = out.at(-1),
      a = out.at(-2);
    if (b && !length(b, p)) continue;
    if (a && b && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out.pop();
    out.push(p);
  }
  return out;
}
// Search only the horizontal and vertical lines through obstacle boundaries.
// Direction is part of the state so a short zigzag can lose to a straighter path.
function detour(start: Point, end: Point, boxes: Box[]) {
  const unique = (v: number[]) => [...new Set(v)].sort((a, b) => a - b);
  const xs = unique([start.x, end.x, ...boxes.flatMap((b) => [b.x, b.x + b.width])]);
  const ys = unique([start.y, end.y, ...boxes.flatMap((b) => [b.y, b.y + b.height])]);
  type Step = {
    i: number;
    j: number;
    p: Point;
    axis: number;
    cost: number;
    score: number;
    prev?: Step;
  };
  const queue: Step[] = [
    { i: xs.indexOf(start.x), j: ys.indexOf(start.y), p: start, axis: 0, cost: 0, score: 0 },
  ];
  const best = new Map<number, number>();
  while (queue.length) {
    const cur = queue.pop()!;
    if (!length(cur.p, end)) {
      const path: Point[] = [];
      for (let s: Step | undefined = cur; s; s = s.prev) path.push(s.p);
      return path.reverse();
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const i = cur.i + dx,
        j = cur.j + dy,
        axis = dx ? 1 : 2;
      if (xs[i] === undefined || ys[j] === undefined) continue;
      const p = { x: xs[i], y: ys[j] };
      const cost = cur.cost + length(cur.p, p) + (cur.axis && cur.axis !== axis ? 40 : 0);
      const key = (j * xs.length + i) * 2 + axis;
      if (cost >= (best.get(key) ?? Infinity) || !clear(cur.p, p, boxes)) continue;
      best.set(key, cost);
      const score = cost + length(p, end);
      let lo = 0,
        hi = queue.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (queue[mid].score > score) lo = mid + 1;
        else hi = mid;
      }
      queue.splice(lo, 0, { i, j, p, axis, cost, score, prev: cur });
    }
  }
}
export function route(w: Wire, boxes: Box[]) {
  const a = boxes.find((b) => b.id === w.source),
    b = boxes.find((b) => b.id === w.target);
  if (!a || !b) return [];
  for (const gap of [22, 10, 3]) {
    const obstacles = boxes.map((r) => ({
      ...r,
      x: r.x - gap,
      y: r.y - gap,
      width: r.width + gap * 2,
      height: r.height + gap * 2,
    }));
    const start = port(a, w.from, gap),
      end = port(b, w.to, gap);
    const first = port(a, w.from, 0),
      last = port(b, w.to, 0);
    if (
      !clear(
        first,
        start,
        obstacles.filter((o) => o.id !== a.id),
      ) ||
      !clear(
        end,
        last,
        obstacles.filter((o) => o.id !== b.id),
      )
    )
      continue;
    const mx = (start.x + end.x) / 2,
      my = (start.y + end.y) / 2;
    const simple = [
      [start, { x: mx, y: start.y }, { x: mx, y: end.y }, end],
      [start, { x: start.x, y: my }, { x: end.x, y: my }, end],
      [start, { x: end.x, y: start.y }, end],
      [start, { x: start.x, y: end.y }, end],
    ];
    if (w.from === 'top' || w.from === 'bottom') simple.reverse();
    const path =
      simple.find((ps) => ps.every((p, i) => !i || clear(ps[i - 1], p, obstacles))) ??
      detour(start, end, obstacles);
    if (path) return simplify([first, ...path, last]);
  }
  return [];
}
type Cubic = [Point, Point, Point, Point];
function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// A Bézier lies inside its control polygon. Split only when that polygon's
// bounding box overlaps an obstacle, rejecting ambiguous slivers conservatively.
function avoids([a, b, c, d]: Cubic, boxes: Box[], depth = 0): boolean {
  const lo = { x: Math.min(a.x, b.x, c.x, d.x), y: Math.min(a.y, b.y, c.y, d.y) };
  const hi = { x: Math.max(a.x, b.x, c.x, d.x), y: Math.max(a.y, b.y, c.y, d.y) };
  if (clear(lo, hi, boxes)) return true;
  if (depth >= 11 || length(lo, hi) < 0.25) return false;
  const ab = mid(a, b),
    bc = mid(b, c),
    cd = mid(c, d);
  const left = mid(ab, bc),
    right = mid(bc, cd),
    center = mid(left, right);
  return (
    avoids([a, ab, left, center], boxes, depth + 1) &&
    avoids([center, right, cd, d], boxes, depth + 1)
  );
}
function toward(p: Point, q: Point, n: number): Point {
  return { x: p.x + Math.sign(q.x - p.x) * n, y: p.y + Math.sign(q.y - p.y) * n };
}
function command([, b, c, d]: Cubic) {
  return ` C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`;
}
function obstacleMargin(boxes: Box[], pad: number) {
  return boxes.map((r) => ({
    ...r,
    x: r.x - pad,
    y: r.y - pad,
    width: r.width + 2 * pad,
    height: r.height + 2 * pad,
  }));
}
export function wirePath(w: Wire, boxes: Box[]) {
  const path = outerPath(w, boxes);
  if (!path) return '';
  const extend = (id: string, side: Side) => {
    const box = boxes.find((b) => b.id === id);
    if (!box?.inset || box.inset[side] < 0.001) return '';
    const p = port(box, side, 2 - box.inset[side]);
    return p.x + ' ' + p.y;
  };
  const from = extend(w.source, w.from),
    to = extend(w.target, w.to);
  return (from ? 'M' + from + ' L' + path.slice(1) : path) + (to ? ' L' + to : '');
}
function outerPath(w: Wire, boxes: Box[]) {
  const a = boxes.find((b) => b.id === w.source),
    b = boxes.find((b) => b.id === w.target);
  if (!a || !b) return '';
  const start = port(a, w.from, 5),
    end = port(b, w.to, 5);
  const horizontal = (s: Side) => s === 'left' || s === 'right';
  const dx = Math.abs(end.x - start.x),
    dy = Math.abs(end.y - start.y);
  const reach = (s: Side) => {
    const along = horizontal(s) ? dx : dy;
    const across = horizontal(s) ? dy : dx;
    if (w.from === w.to) return Math.min(200, Math.max(36, across * 0.25, along));
    if (horizontal(w.from) === horizontal(w.to)) return Math.min(260, along * 0.55);
    return Math.max(14, Math.min(260, along * 0.55));
  };
  const obstacles = obstacleMargin(boxes, 4);
  const move = `M${start.x} ${start.y}`;
  for (const scale of [1, 0.75, 0.45]) {
    const curve: Cubic = [
      start,
      port(a, w.from, 5 + reach(w.from) * scale),
      port(b, w.to, 5 + reach(w.to) * scale),
      end,
    ];
    if (length(start, curve[1]) && length(end, curve[2]) && avoids(curve, obstacles))
      return move + command(curve);
  }
  // Use the obstacle router as a guide. Share tangents at the midpoints of
  // adjacent segments, then pull the handles inward only where space is tight.
  const points = route(w, boxes);
  if (points.length < 2) return '';
  const padded = obstacleMargin(boxes, 1.5);
  const first = port(a, w.from, 2),
    last = port(b, w.to, 2);
  let path = `M${first.x} ${first.y}`;
  if (points.length === 2) return path + ` L${last.x} ${last.y}`;
  let prev = first;
  for (let i = 1; i < points.length - 1; i++) {
    const bend = points[i];
    const next = i === points.length - 2 ? last : mid(bend, points[i + 1]);
    let fitted = false;
    for (const factor of [0.5, 0.65, 0.8, 0.9, 0.97, 1]) {
      const c: Cubic = [
        prev,
        toward(prev, bend, length(prev, bend) * factor),
        toward(next, bend, length(next, bend) * factor),
        next,
      ];
      if (avoids(c, padded)) {
        path += command(c);
        fitted = true;
        break;
      }
    }
    if (!fitted) path += ` L${bend.x} ${bend.y} L${next.x} ${next.y}`;
    prev = next;
  }
  return path;
}

import { buildDemo } from './build-demo.mjs';
const stages = Array.from({ length: 100 }, (_, i) => ({
  id: 's' + i,
  title: 'Stage ' + (i + 1),
  description: 'Performance test',
  label: '',
  priority: '',
  deadline: '',
  x: i * 680,
  y: 0,
  tasks: Array.from({ length: 20 }, (_, j) => ({
    id: i + '-' + j,
    title: 'Task ' + (j + 1),
    status: 'План',
    note: '',
    date: '',
    url: '',
  })),
}));
await buildDemo(
  [{ id: 'stress', title: '100 stages · 2,000 tasks', stages, annotations: [] }],
  'stress',
  'RosenZu',
);

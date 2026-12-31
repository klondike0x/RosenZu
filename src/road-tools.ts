import type { Road } from './Board';
import { locale } from './i18n';
import type { Box, Point } from './routes';
export const say = (ru: string, en: string) => (locale() === 'ru-RU' ? ru : en);
type Stage = Road['stages'][number];
export function localDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function findTasks(s: Stage, q: string) {
  const key = q.toLowerCase().trim();
  return key
    ? s.tasks
        .flatMap((t) => [t, ...(t.subtasks ?? [])])
        .filter((t) => [t.title, t.note, t.url].some((v) => v?.toLowerCase().includes(key)))
    : [];
}
export function matchStage(s: Stage, q: string) {
  return (
    !q.trim() ||
    [s.title, s.description, s.label].some((v) =>
      v?.toLowerCase().includes(q.trim().toLowerCase()),
    ) ||
    !!findTasks(s, q).length
  );
}
export function summary(road: Road, today = localDay()) {
  const tasks = road.stages.flatMap((s) =>
    s.tasks.flatMap((t) => (t.subtasks?.length ? t.subtasks : [t])),
  );
  const done = tasks.filter((t) => t.status === 'Готово').length;
  const dates = tasks
    .filter((t) => t.date && t.status !== 'Готово')
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    done,
    total: tasks.length,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    late: dates.filter((t) => t.date < today),
    next: dates.filter((t) => t.date >= today),
  };
}
const uid = () => crypto.randomUUID();
export function duplicateRoad(r: Road): Road {
  const ids = new Map([...r.stages, ...(r.annotations ?? [])].map((n) => [n.id, uid()]));
  return {
    ...r,
    id: uid(),
    stages: r.stages.map((s) => ({
      ...s,
      id: ids.get(s.id)!,
      tasks: s.tasks.map((t) => ({
        ...t,
        id: uid(),
        subtasks: t.subtasks?.map((c) => ({ ...c, id: uid() })),
      })),
    })),
    annotations: r.annotations?.map((m) => ({ ...m, id: ids.get(m.id)! })),
    wires: r.wires
      ?.filter((w) => ids.has(w.source) && ids.has(w.target))
      .map((w) => ({ ...w, source: ids.get(w.source)!, target: ids.get(w.target)! })),
  };
}
export function arrange(road: Road, measure: (id: string) => { height?: number } | undefined) {
  // Reserve the area below existing notes and artwork. Follow map order in alternating rows.
  const cols = Math.ceil(Math.sqrt(road.stages.length));
  const stride = Math.max(510, ...road.stages.map((s) => s.width ?? 510)) + 140;
  let y = Math.max(0, ...(road.annotations?.map((m) => m.y + Math.hypot(m.w, m.h) + 100) ?? []));
  let row = 0;
  const stages = road.stages.map((s, i) => {
    if (i && i % cols === 0) {
      y += row + 130;
      row = 0;
    }
    row = Math.max(
      row,
      measure(s.id)?.height ??
        220 + 36 * s.tasks.reduce((n, t) => n + 1 + (t.subtasks?.length ?? 0), 0),
    );
    const n = Math.floor(i / cols) % 2 ? cols - 1 - (i % cols) : i % cols;
    return { ...s, x: n * stride, y };
  });
  const wires = [...(road.wires ?? [])];
  for (let i = 1; i < stages.length; i++) {
    const a = stages[i - 1],
      b = stages[i];
    if (wires.some((w) => w.source === a.id && w.target === b.id)) continue;
    if (a.x >= b.x)
      wires.push({
        source: a.id,
        target: b.id,
        from: a.x === b.x ? 'bottom' : 'left',
        to: a.x === b.x ? 'top' : 'right',
        auto: true,
        dashed: false,
      });
  }
  return { ...road, stages, wires };
}
export function align(item: Box, others: Box[], tolerance: number) {
  const position: Point = { x: item.x, y: item.y },
    guides: Partial<Point> = {};
  for (const axis of ['x', 'y'] as const) {
    const size = axis === 'x' ? 'width' : 'height';
    let closest = tolerance;
    for (const other of others)
      for (const factor of [0, 0.5, 1]) {
        const line = other[axis] + other[size] * factor;
        const delta = line - item[axis] - item[size] * factor;
        if (Math.abs(delta) < closest) {
          closest = Math.abs(delta);
          position[axis] = item[axis] + delta;
          guides[axis] = line;
        }
      }
  }
  return { position, guides };
}
export function templates() {
  return [
    [
      say('Разработка игры', 'Game development'),
      say(
        'Концепция|Описать игровой цикл|Нарисовать уровень;Прототип|Настроить управление|Собрать первую сцену;Плейтест|Пригласить игроков|Исправить ошибки;Релиз|Подготовить трейлер|Опубликовать игру',
        'Concept|Define the core loop|Sketch a level;Prototype|Set up controls|Build a first scene;Playtest|Invite players|Fix bugs;Launch|Cut a trailer|Publish the game',
      ),
    ],
    [
      say('Приложение', 'App development'),
      say(
        'Исследование|Определить аудиторию|Провести интервью;Дизайн|Нарисовать экраны|Проверить навигацию;Разработка|Собрать MVP|Написать тесты;Публикация|Собрать установщик|Выпустить версию',
        'Research|Define the audience|Interview users;Design|Draft screens|Test navigation;Build|Implement the MVP|Write tests;Publish|Build installer|Ship release',
      ),
    ],
    [
      say('План обучения', 'Learning plan'),
      say(
        'Цель|Выбрать навык|Оценить уровень;Теория|Выбрать курс|Составить расписание;Практика|Решить упражнения|Собрать проект;Итоги|Получить отзыв|Обновить портфолио',
        'Goal|Choose a skill|Assess current level;Theory|Select a course|Schedule lessons;Practice|Solve exercises|Build a project;Review|Ask for feedback|Update portfolio',
      ),
    ],
    [
      say('Запуск продукта', 'Product launch'),
      say(
        'Спрос|Описать проблему|Проверить гипотезу;Подготовка|Собрать лендинг|Определить цену;Запуск|Открыть доступ|Разослать анонс;Анализ|Собрать отзывы|Проверить конверсию',
        'Demand|Define the problem|Validate hypothesis;Preparation|Build landing page|Choose pricing;Launch|Open access|Send announcement;Review|Gather feedback|Check conversion',
      ),
    ],
  ];
}
export function makeTemplate(index: number, demo = false): Road {
  const [title, content] = templates()[index];
  return arrange(
    {
      id: uid(),
      title,
      stages: content.split(';').map((line, i) => {
        const [name, ...tasks] = line.split('|');
        return {
          id: uid(),
          x: 0,
          y: 0,
          title: name,
          description: '',
          deadline: demo ? localDay(i * 4) : '',
          priority: demo && i === 1 ? 'Высокий' : '',
          tasks: tasks.map((title, j) => ({
            id: uid(),
            title,
            status: demo && i * 2 + j < 3 ? 'Готово' : 'План',
            note: '',
            date: '',
            url: '',
          })),
        };
      }),
    },
    () => undefined,
  );
}

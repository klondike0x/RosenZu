import { describe, expect, it } from 'vitest';
import { parseRoadmapFile, serializeRoadmap, suggestFileName } from '@/features/file/parse';

const VALID_DOCUMENT = {
  format: 'rosenzu',
  version: 1,
  title: 'Запуск продукта',
  createdAt: '2024-01-01T10:00:00.000Z',
  updatedAt: '2024-01-02T10:00:00.000Z',
  milestones: [
    { id: 'm1', title: 'Исследование', status: 'in_progress', date: '2024-02-01' },
    { id: 'm2', title: 'MVP', status: 'planned' },
  ],
  tasks: [
    { id: 't1', milestoneId: 'm1', title: 'Интервью', progress: 50, x: 10, y: 20 },
    { id: 't2', milestoneId: 'm2', title: 'Прототип', progress: 100, x: 30, y: 40 },
  ],
  links: [{ id: 'l1', from: 't1', to: 't2' }],
};

function asText(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

describe('parseRoadmapFile', () => {
  it('reads a valid document', () => {
    const result = parseRoadmapFile(asText(VALID_DOCUMENT));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doc.title).toBe('Запуск продукта');
    expect(result.doc.milestones).toHaveLength(2);
    expect(result.doc.tasks).toHaveLength(2);
    expect(result.doc.links).toHaveLength(1);
    expect(result.warnings).toEqual([]);
    expect(result.appliedMigrations).toEqual([]);
    expect(result.sourceVersion).toBe(1);
  });

  it('strips a UTF-8 BOM', () => {
    const result = parseRoadmapFile(`\uFEFF${asText(VALID_DOCUMENT)}`);
    expect(result.ok).toBe(true);
  });

  it('rejects an empty file', () => {
    const result = parseRoadmapFile('   \n ');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('invalid-json');
  });

  it('rejects broken JSON and keeps the parser message', () => {
    const result = parseRoadmapFile('{ "format": "rosenzu", ');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('invalid-json');
    expect(result.error.details[0]).toBeTruthy();
  });

  it('rejects a JSON file that is not a RosenZu map', () => {
    const result = parseRoadmapFile(asText({ hello: 'world' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('not-rosenzu');
  });

  it('rejects a JSON array', () => {
    const result = parseRoadmapFile(asText([1, 2, 3]));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('not-rosenzu');
  });

  it('refuses a newer schema version instead of dropping data', () => {
    const result = parseRoadmapFile(asText({ ...VALID_DOCUMENT, version: 99 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('unsupported-version');
    expect(result.error.message).toContain('99');
  });

  it('reports field-level problems for an invalid document', () => {
    const broken = {
      ...VALID_DOCUMENT,
      tasks: [{ ...VALID_DOCUMENT.tasks[0], progress: 140 }],
    };
    const result = parseRoadmapFile(asText(broken));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('invalid-document');
    expect(result.error.details.join(' ')).toContain('tasks.0.progress');
  });

  it('rejects duplicate ids', () => {
    const duplicate = {
      ...VALID_DOCUMENT,
      tasks: [VALID_DOCUMENT.tasks[0], { ...VALID_DOCUMENT.tasks[1], id: 't1' }],
      links: [],
    };
    const result = parseRoadmapFile(asText(duplicate));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('invalid-document');
    expect(result.error.details.join(' ')).toContain('t1');
  });

  it('drops dangling links and reports it', () => {
    const doc = {
      ...VALID_DOCUMENT,
      links: [
        { id: 'l1', from: 't1', to: 'ghost' },
        { id: 'l2', from: 't1', to: 't2' },
      ],
    };
    const result = parseRoadmapFile(asText(doc));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doc.links.map((link) => link.id)).toEqual(['l2']);
    expect(result.warnings.join(' ')).toContain('несуществующими');
  });

  it('drops self links and duplicates', () => {
    const doc = {
      ...VALID_DOCUMENT,
      links: [
        { id: 'l1', from: 't1', to: 't1' },
        { id: 'l2', from: 't1', to: 't2' },
        { id: 'l3', from: 't2', to: 't1' },
      ],
    };
    const result = parseRoadmapFile(asText(doc));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doc.links).toHaveLength(1);
    expect(result.warnings.join(' ')).toContain('самой собой');
    expect(result.warnings.join(' ')).toContain('повторяющихся');
  });

  it('keeps tasks whose milestone is missing and warns about them', () => {
    const doc = {
      ...VALID_DOCUMENT,
      milestones: [VALID_DOCUMENT.milestones[0]],
      tasks: [VALID_DOCUMENT.tasks[0], { ...VALID_DOCUMENT.tasks[1], milestoneId: 'gone' }],
    };
    const result = parseRoadmapFile(asText(doc));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doc.tasks).toHaveLength(2);
    expect(result.warnings.join(' ')).toContain('без существующего этапа');
  });

  it('migrates a version 0 prototype file', () => {
    const legacy = {
      format: 'rosenzu',
      version: 0,
      map: 'Старый прототип',
      milestones: [{ id: 'old-m', name: 'Старт', state: 'doing', when: '2024-03-01' }],
      tasks: [
        { id: 'old-t', name: 'Сделать', milestone: 'old-m', percent: 55, pos: { x: 12, y: 24 } },
      ],
      links: [{ source: 'old-t', target: 'old-t' }],
      customRootField: { keep: true },
    };

    const result = parseRoadmapFile(asText(legacy));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sourceVersion).toBe(0);
    expect(result.appliedMigrations).toEqual(['v0-prototype-to-v1']);
    expect(result.doc.title).toBe('Старый прототип');
    expect(result.doc.milestones[0]).toMatchObject({
      id: 'old-m',
      title: 'Старт',
      status: 'in_progress',
      date: '2024-03-01',
    });
    expect(result.doc.tasks[0]).toMatchObject({
      id: 'old-t',
      milestoneId: 'old-m',
      title: 'Сделать',
      progress: 55,
      x: 12,
      y: 24,
    });
    // The self link is removed, but the unknown root field survives the migration.
    expect(result.doc.links).toHaveLength(0);
    expect((result.doc as Record<string, unknown>).customRootField).toEqual({ keep: true });
  });

  it('keeps unknown keys of entities', () => {
    const doc = {
      ...VALID_DOCUMENT,
      tasks: [{ ...VALID_DOCUMENT.tasks[0], colour: 'rose' }],
      links: [],
    };
    const result = parseRoadmapFile(asText(doc));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((result.doc.tasks[0] as Record<string, unknown>).colour).toBe('rose');
  });

  it('reads subtasks and priority and writes them back', () => {
    const doc = {
      ...VALID_DOCUMENT,
      tasks: [
        {
          ...VALID_DOCUMENT.tasks[0],
          priority: 'high',
          subtasks: [
            { id: 's1', title: 'Первый шаг', done: true },
            { id: 's2', title: 'Второй шаг', done: false },
          ],
        },
      ],
    };

    const result = parseRoadmapFile(asText(doc));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.doc.tasks[0]!.priority).toBe('high');
    expect(result.doc.tasks[0]!.subtasks).toHaveLength(2);

    const written = JSON.parse(serializeRoadmap(result.doc)) as {
      tasks: { priority?: string; subtasks?: { id: string; done: boolean }[] }[];
    };
    expect(written.tasks[0]!.priority).toBe('high');
    expect(written.tasks[0]!.subtasks?.map((subtask) => subtask.id)).toEqual(['s1', 's2']);
  });

  it('keeps a task without a checklist and without a priority valid', () => {
    const result = parseRoadmapFile(asText(VALID_DOCUMENT));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.doc.tasks[0]!.subtasks).toBeUndefined();
    expect(result.doc.tasks[0]!.priority).toBeUndefined();
  });

  it('rejects an unknown priority', () => {
    const doc = {
      ...VALID_DOCUMENT,
      tasks: [{ ...VALID_DOCUMENT.tasks[0], priority: 'urgent' }],
    };

    const result = parseRoadmapFile(asText(doc));
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.code).toBe('invalid-document');
    expect(result.error.details.join(' ')).toContain('tasks.0.priority');
  });
});

describe('serializeRoadmap', () => {
  it('round-trips a document and refreshes updatedAt', () => {
    const parsed = parseRoadmapFile(asText(VALID_DOCUMENT));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const now = new Date('2025-05-05T12:00:00.000Z');
    const text = serializeRoadmap(parsed.doc, now);
    const written = JSON.parse(text) as Record<string, unknown>;

    expect(text.endsWith('\n')).toBe(true);
    expect(written.updatedAt).toBe(now.toISOString());
    expect(written.createdAt).toBe(VALID_DOCUMENT.createdAt);

    const reparsed = parseRoadmapFile(text);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;
    expect(reparsed.doc.tasks).toEqual(parsed.doc.tasks);
    expect(reparsed.doc.milestones).toEqual(parsed.doc.milestones);
  });

  it('writes unknown root keys back', () => {
    const parsed = parseRoadmapFile(asText({ ...VALID_DOCUMENT, pluginData: [1, 2] }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const written = JSON.parse(serializeRoadmap(parsed.doc)) as Record<string, unknown>;
    expect(written.pluginData).toEqual([1, 2]);
  });
});

describe('suggestFileName', () => {
  it('sanitizes characters that are unsafe in file names', () => {
    expect(suggestFileName('План: Q1/Q2 * ?')).toBe('План- Q1-Q2.rosenzu');
  });

  it('falls back to a generic name', () => {
    expect(suggestFileName('   ')).toBe('roadmap.rosenzu');
  });

  it('limits the length', () => {
    const name = suggestFileName('a'.repeat(200));
    expect(name.length).toBeLessThanOrEqual('a'.repeat(80).length + '.rosenzu'.length);
  });
});

import { describe, expect, it } from 'vitest';
import { migrateDocument, MigrationError, migrateV0ToV1 } from '@/features/file/migrations';

describe('migrateV0ToV1', () => {
  it('maps legacy milestone fields and keeps unknown keys', () => {
    const migrated = migrateV0ToV1({
      format: 'rosenzu',
      version: 0,
      title: 'Прототип',
      milestones: [
        { id: 'm1', name: 'Альфа', when: '2024-01-05', state: 'done', extra: 1 },
        { id: 'm2', title: 'Бета', status: 'blocked' },
      ],
    });

    expect(migrated.version).toBe(1);
    const milestones = migrated.milestones as Array<Record<string, unknown>>;
    expect(milestones[0]).toEqual({
      id: 'm1',
      title: 'Альфа',
      date: '2024-01-05',
      status: 'done',
      extra: 1,
    });
    expect(milestones[1]).toMatchObject({ id: 'm2', title: 'Бета', status: 'blocked' });
    expect(milestones[1]).not.toHaveProperty('name');
  });

  it('clamps progress and flattens the legacy position', () => {
    const migrated = migrateV0ToV1({
      tasks: [
        { id: 't1', milestone: 'm1', name: 'A', percent: 240, pos: { x: 4, y: 8 } },
        { id: 't2', milestone: 'm1', name: 'B', percent: -3, pos: { x: 'x', y: 2 } },
      ],
    });

    const tasks = migrated.tasks as Array<Record<string, unknown>>;
    expect(tasks[0]).toMatchObject({ progress: 100, x: 4, y: 8 });
    expect(tasks[1]).toMatchObject({ progress: 0, x: 0, y: 2 });
    expect(tasks[0]).not.toHaveProperty('percent');
    expect(tasks[0]).not.toHaveProperty('pos');
  });

  it('generates ids when they are missing and remaps link endpoints', () => {
    const migrated = migrateV0ToV1({
      milestones: [{ name: 'Без id' }],
      tasks: [{ name: 'Без id', milestone: 'm1' }],
      links: [{ source: '', target: '' }],
    });

    const milestones = migrated.milestones as Array<Record<string, unknown>>;
    const tasks = migrated.tasks as Array<Record<string, unknown>>;
    const links = migrated.links as Array<Record<string, unknown>>;

    expect(milestones[0]!.id).toBe('m1');
    expect(tasks[0]!.id).toBe('t1');
    expect(links[0]).toMatchObject({ id: 'l1', from: '', to: '' });
  });

  it('normalises status aliases and defaults to planned', () => {
    const migrated = migrateV0ToV1({
      milestones: [{ id: 'a', state: 'WIP' }, { id: 'b', state: 'shipped' }, { id: 'c' }],
    });
    const statuses = (migrated.milestones as Array<Record<string, unknown>>).map(
      (item) => item.status,
    );
    expect(statuses).toEqual(['in_progress', 'planned', 'planned']);
  });

  it('is defensive about malformed collections', () => {
    const migrated = migrateV0ToV1({ milestones: 'oops', tasks: null, links: 42 });
    expect(migrated.milestones).toEqual([]);
    expect(migrated.tasks).toEqual([]);
    expect(migrated.links).toEqual([]);
    expect(migrated.title).toBe('Карта');
  });
});

describe('migrateDocument', () => {
  it('returns the document untouched when it is already current', () => {
    const raw = { format: 'rosenzu', version: 1, milestones: [] };
    const result = migrateDocument(raw, 1, 1);
    expect(result.applied).toEqual([]);
    expect(result.document).toEqual(raw);
  });

  it('runs every migration in order', () => {
    const result = migrateDocument({ version: 0, milestones: [] }, 0, 1);
    expect(result.applied).toEqual(['v0-prototype-to-v1']);
    expect(result.document.version).toBe(1);
  });

  it('fails when a migration step is missing', () => {
    expect(() => migrateDocument({ version: 0 }, 0, 5)).toThrow(MigrationError);
  });

  it('fails on a non-object document', () => {
    expect(() => migrateDocument([], 0, 1)).toThrow(MigrationError);
  });
});

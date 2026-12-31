import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRoadmapFile } from '@/features/file/parse';

/**
 * The bundled example is documentation: it must keep opening in the current build, otherwise
 * the README teaches a format the application no longer accepts.
 */
describe('examples/demo-roadmap.rosenzu', () => {
  const contents = readFileSync(resolve('examples/demo-roadmap.rosenzu'), 'utf8');

  it('opens without warnings', () => {
    const result = parseRoadmapFile(contents);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.warnings).toEqual([]);
    expect(result.doc.title).toBe('Запуск RosenZu');
    expect(result.doc.milestones).toHaveLength(3);
    expect(result.doc.tasks).toHaveLength(6);
    expect(result.doc.links).toHaveLength(4);
  });

  it('only links existing tasks', () => {
    const result = parseRoadmapFile(contents);
    if (!result.ok) throw new Error('example must parse');

    const ids = new Set(result.doc.tasks.map((task) => task.id));
    for (const link of result.doc.links) {
      expect(ids.has(link.from)).toBe(true);
      expect(ids.has(link.to)).toBe(true);
    }
  });
});

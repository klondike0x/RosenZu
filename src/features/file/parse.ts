import type { ZodError } from 'zod';
import { isPlainObject, migrateDocument } from './migrations';
import {
  RoadmapDocumentSchema,
  ROSENZU_FORMAT,
  SCHEMA_VERSION,
  type Link,
  type RoadmapDocument,
} from './schema';

export type ParseErrorCode =
  'invalid-json' | 'not-rosenzu' | 'unsupported-version' | 'invalid-document' | 'migration-failed';

export interface ParseError {
  code: ParseErrorCode;
  /** Human-readable message, safe to show in the interface as-is. */
  message: string;
  /** Field-level details (paths, counts, parser messages). */
  details: string[];
}

export interface ParseSuccess {
  ok: true;
  doc: RoadmapDocument;
  /** Non-fatal repairs applied while loading (pruned links, tasks without a milestone). */
  warnings: string[];
  /** Names of the migrations that were applied, in order. */
  appliedMigrations: string[];
  /** Version stored in the file before migration. */
  sourceVersion: number;
}

export type ParseResult = ParseSuccess | { ok: false; error: ParseError };

function fail(code: ParseErrorCode, message: string, details: string[] = []): ParseResult {
  return { ok: false, error: { code, message, details } };
}

function formatZodIssues(error: ZodError): string[] {
  const limit = 8;
  const issues = error.issues.slice(0, limit).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(корень файла)';
    return `${path}: ${issue.message}`;
  });
  if (error.issues.length > limit) {
    issues.push(`…и ещё ${error.issues.length - limit} ошибок.`);
  }
  return issues;
}

/** Ids must be unique: links refer to them, so a duplicate would make the map ambiguous. */
function findDuplicateIds(doc: RoadmapDocument): string[] {
  const problems: string[] = [];
  const milestoneIds = new Set<string>();
  const taskIds = new Set<string>();
  const linkIds = new Set<string>();

  for (const milestone of doc.milestones) {
    if (milestoneIds.has(milestone.id)) {
      problems.push(`Этап с id "${milestone.id}" встречается несколько раз.`);
    }
    milestoneIds.add(milestone.id);
  }

  for (const task of doc.tasks) {
    if (taskIds.has(task.id)) {
      problems.push(`Задача с id "${task.id}" встречается несколько раз.`);
    }
    if (milestoneIds.has(task.id)) {
      problems.push(`id "${task.id}" используется и этапом, и задачей.`);
    }
    taskIds.add(task.id);
  }

  for (const link of doc.links) {
    if (linkIds.has(link.id)) {
      problems.push(`Связь с id "${link.id}" встречается несколько раз.`);
    }
    linkIds.add(link.id);
  }

  return problems;
}

/**
 * Repairs references that cannot be resolved without losing user data:
 * links to missing tasks are removed, duplicate and self links are collapsed, while tasks
 * pointing at an unknown milestone are kept and reported (the user can pick a milestone
 * in the properties panel instead of silently losing the task).
 */
function normalizeReferences(doc: RoadmapDocument): { doc: RoadmapDocument; warnings: string[] } {
  const taskIds = new Set(doc.tasks.map((task) => task.id));
  const milestoneIds = new Set(doc.milestones.map((milestone) => milestone.id));
  const seen = new Set<string>();
  const links: Link[] = [];
  let dangling = 0;
  let selfLinks = 0;
  let repeated = 0;

  for (const link of doc.links) {
    if (!taskIds.has(link.from) || !taskIds.has(link.to)) {
      dangling += 1;
      continue;
    }
    if (link.from === link.to) {
      selfLinks += 1;
      continue;
    }
    // One connection between two tasks, regardless of direction: two arrows on top of
    // each other would only look like a duplicate. This mirrors the store rule.
    const key = [link.from, link.to].sort().join('<->');
    if (seen.has(key)) {
      repeated += 1;
      continue;
    }
    seen.add(key);
    links.push(link);
  }

  const orphanTasks = doc.tasks.filter((task) => !milestoneIds.has(task.milestoneId)).length;
  const warnings: string[] = [];

  if (dangling > 0) warnings.push(`Удалено связей с несуществующими задачами: ${dangling}.`);
  if (selfLinks > 0) warnings.push(`Удалено связей задачи с самой собой: ${selfLinks}.`);
  if (repeated > 0) warnings.push(`Удалено повторяющихся связей: ${repeated}.`);
  if (orphanTasks > 0) {
    warnings.push(
      `Задач без существующего этапа: ${orphanTasks}. Выберите этап в панели свойств, чтобы они встали на место.`,
    );
  }

  if (links.length === doc.links.length) {
    return { doc, warnings };
  }

  return { doc: { ...doc, links }, warnings };
}

export function parseRoadmapFile(text: string): ParseResult {
  const source = text.replace(/^\uFEFF/, '').trim();

  if (source.length === 0) {
    return fail('invalid-json', 'Файл пуст: в нём нет данных карты.');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (error) {
    return fail('invalid-json', 'Не удалось прочитать JSON в файле.', [
      error instanceof Error ? error.message : String(error),
    ]);
  }

  if (!isPlainObject(raw)) {
    return fail('not-rosenzu', 'Это не файл карты RosenZu: ожидался JSON-объект.');
  }

  if (raw.format !== ROSENZU_FORMAT) {
    return fail('not-rosenzu', 'Это не файл карты RosenZu: в нём нет поля format: "rosenzu".');
  }

  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    return fail('invalid-document', 'В файле не указана корректная версия формата.', [
      'Поле "version" должно быть целым неотрицательным числом.',
    ]);
  }

  // Newer files are not opened: we cannot know which fields changed, and silently dropping
  // them would be worse than asking the user to update the application.
  if (version > SCHEMA_VERSION) {
    return fail(
      'unsupported-version',
      `Файл создан более новой версией RosenZu (версия ${version}). Эта сборка поддерживает версии до ${SCHEMA_VERSION}. Обновите RosenZu — данные в файле не повреждены.`,
    );
  }

  let candidate: unknown = raw;
  let appliedMigrations: string[] = [];

  if (version < SCHEMA_VERSION) {
    try {
      const result = migrateDocument(raw, version, SCHEMA_VERSION);
      candidate = result.document;
      appliedMigrations = result.applied;
    } catch (error) {
      return fail(
        'migration-failed',
        error instanceof Error
          ? error.message
          : 'Не удалось обновить файл до текущей версии формата.',
      );
    }
  }

  const parsed = RoadmapDocumentSchema.safeParse(candidate);
  if (!parsed.success) {
    return fail(
      'invalid-document',
      'Файл не соответствует формату карты RosenZu.',
      formatZodIssues(parsed.error),
    );
  }

  const doc: RoadmapDocument = parsed.data;
  const duplicateProblems = findDuplicateIds(doc);
  if (duplicateProblems.length > 0) {
    return fail('invalid-document', 'В файле повторяются идентификаторы.', duplicateProblems);
  }

  const { doc: normalized, warnings } = normalizeReferences(doc);

  return {
    ok: true,
    doc: normalized,
    warnings,
    appliedMigrations,
    sourceVersion: version,
  };
}

/**
 * Serializes a document for saving. `updatedAt` is refreshed at write time so that editing
 * never pollutes undo history with timestamp-only changes.
 * Unknown keys (root and per entity) are written back unchanged.
 */
export function serializeRoadmap(doc: RoadmapDocument, now: Date = new Date()): string {
  const rest = { ...doc } as Record<string, unknown>;
  for (const key of [
    'format',
    'version',
    'title',
    'createdAt',
    'updatedAt',
    'milestones',
    'tasks',
    'links',
  ]) {
    delete rest[key];
  }

  const payload: Record<string, unknown> = {
    format: ROSENZU_FORMAT,
    version: SCHEMA_VERSION,
    title: doc.title,
    createdAt: doc.createdAt,
    updatedAt: now.toISOString(),
    milestones: doc.milestones,
    tasks: doc.tasks,
    links: doc.links,
    ...rest,
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}

/** Turns a map title into a safe cross-platform file name. */
export function suggestFileName(title: string): string {
  const base = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    // Collapse repeated separators and trim leftovers at both ends.
    .replace(/-{2,}/g, '-')
    .replace(/^[\s\-.]+|[\s\-.]+$/g, '')
    .slice(0, 80)
    .replace(/[\s\-.]+$/g, '');
  return `${base || 'roadmap'}.rosenzu`;
}

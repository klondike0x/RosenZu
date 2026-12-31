/**
 * Version migrations live in their own functions so that every format change is a small,
 * reviewable and testable step. A migration receives the raw (unvalidated) document of the
 * previous version and returns the raw document of the next version; validation happens
 * after the whole chain has run.
 */

export type RawDocument = Record<string, unknown>;

export interface Migration {
  /** Version the migration reads. */
  readonly from: number;
  /** Version the migration produces. Must be `from + 1`. */
  readonly to: number;
  /** Stable name, reported to the user and used in tests. */
  readonly name: string;
  migrate(document: RawDocument): RawDocument;
}

export class MigrationError extends Error {
  constructor(
    readonly fromVersion: number,
    message: string,
  ) {
    super(message);
    this.name = 'MigrationError';
  }
}

export function isPlainObject(value: unknown): value is RawDocument {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): RawDocument {
  return isPlainObject(value) ? value : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampProgress(value: unknown): number {
  const numeric = Math.round(asFiniteNumber(value, 0));
  return Math.min(100, Math.max(0, numeric));
}

const STATUS_ALIASES: Record<string, string> = {
  plan: 'planned',
  planned: 'planned',
  backlog: 'planned',
  todo: 'planned',
  new: 'planned',
  progress: 'in_progress',
  in_progress: 'in_progress',
  inprogress: 'in_progress',
  doing: 'in_progress',
  wip: 'in_progress',
  done: 'done',
  complete: 'done',
  completed: 'done',
  finished: 'done',
  blocked: 'blocked',
  block: 'blocked',
  stuck: 'blocked',
};

function normalizeStatus(value: unknown): string {
  const key = asString(value, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return STATUS_ALIASES[key] ?? STATUS_ALIASES[key.replace(/_/g, '')] ?? 'planned';
}

function nextId(prefix: string, index: number): string {
  return `${prefix}${index + 1}`;
}

/**
 * Version 0 is the first internal prototype format: milestones used `name`/`when`/`state`,
 * tasks used `milestone`/`name`/`percent` and a nested `pos`, and links used `source`/`target`.
 * The migration maps those fields onto the v1 names, drops the migrated legacy keys and keeps
 * every key it does not know about.
 */
export function migrateV0ToV1(document: RawDocument): RawDocument {
  const now = new Date().toISOString();

  const milestoneIdMap = new Map<string, string>();
  const milestones = asArray(document.milestones).map((rawMilestone, index) => {
    const milestone = asRecord(rawMilestone);
    const legacyId = asString(milestone.id, '');
    const id = legacyId || nextId('m', index);
    if (legacyId) milestoneIdMap.set(legacyId, id);
    const { name, when, state, ...rest } = milestone;
    return {
      ...rest,
      id,
      title: asString(milestone.title) || asString(name),
      date: asString(milestone.date) || asString(when) || undefined,
      status: normalizeStatus(milestone.status ?? state),
    };
  });

  const taskIdMap = new Map<string, string>();
  const tasks = asArray(document.tasks).map((rawTask, index) => {
    const task = asRecord(rawTask);
    const legacyId = asString(task.id, '');
    const id = legacyId || nextId('t', index);
    if (legacyId) taskIdMap.set(legacyId, id);
    const legacyMilestone = asString(task.milestone) || asString(task.milestoneId);
    const position = asRecord(task.pos);
    const { name, percent, pos: _legacyPosition, milestone: _legacyMilestoneKey, ...rest } = task;
    return {
      ...rest,
      id,
      milestoneId: milestoneIdMap.get(legacyMilestone) ?? legacyMilestone,
      title: asString(task.title) || asString(name),
      progress: clampProgress(task.progress ?? percent),
      x: asFiniteNumber(task.x, asFiniteNumber(position.x, 0)),
      y: asFiniteNumber(task.y, asFiniteNumber(position.y, 0)),
      notes: asString(task.notes),
    };
  });

  const remap = (id: string) => milestoneIdMap.get(id) ?? taskIdMap.get(id) ?? id;

  const links = asArray(document.links).map((rawLink, index) => {
    const link = asRecord(rawLink);
    const { source, target, ...rest } = link;
    return {
      ...rest,
      id: asString(link.id) || nextId('l', index),
      from: remap(asString(link.from) || asString(source)),
      to: remap(asString(link.to) || asString(target)),
    };
  });

  const { map, ...rest } = document;

  return {
    ...rest,
    format: 'rosenzu',
    version: 1,
    title: asString(document.title) || asString(map) || 'Карта',
    createdAt: asString(document.createdAt, now),
    updatedAt: asString(document.updatedAt, now),
    milestones,
    tasks,
    links,
  };
}

/** Ordered migration chain. Add new migrations here and bump `SCHEMA_VERSION`. */
export const MIGRATIONS: readonly Migration[] = [
  { from: 0, to: 1, name: 'v0-prototype-to-v1', migrate: migrateV0ToV1 },
];

export interface MigrationResult {
  /** Document at the target version (still unvalidated). */
  document: RawDocument;
  /** Names of the applied migrations, in order. Empty when the file is already current. */
  applied: string[];
}

/**
 * Runs the migration chain from `fromVersion` up to `targetVersion`.
 * Throws `MigrationError` when a step is missing, so the caller can show a readable warning
 * instead of crashing on a document it does not understand.
 */
export function migrateDocument(
  raw: unknown,
  fromVersion: number,
  targetVersion: number,
): MigrationResult {
  if (!isPlainObject(raw)) {
    throw new MigrationError(fromVersion, 'Документ повреждён: ожидался JSON-объект.');
  }
  let document: RawDocument = raw;
  let version = fromVersion;
  const applied: string[] = [];

  while (version < targetVersion) {
    const migration = MIGRATIONS.find((candidate) => candidate.from === version);
    if (!migration) {
      throw new MigrationError(
        version,
        `Нет миграции с версии ${version}. Файл мог быть создан несовместимой сборкой RosenZu.`,
      );
    }
    document = migration.migrate(document);
    applied.push(migration.name);
    version = migration.to;
  }

  return { document: { ...document, version: targetVersion }, applied };
}

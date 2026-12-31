import { z } from 'zod';

/**
 * The `.rosenzu` file is plain UTF-8 JSON with an explicit schema version.
 *
 * Two rules shape this module:
 * 1. Unknown keys are preserved (`passthrough`), so a file written by a newer minor build
 *    of RosenZu does not lose data when it is opened and saved by an older build.
 * 2. The exported TypeScript types stay strict (they are inferred from the object shapes,
 *    not from the passthrough schemas), so application code cannot rely on arbitrary keys.
 *
 * Attachments (images) are out of scope for version 1, but the format is planned to grow
 * into a zip container: `document.json` keeps exactly this JSON, and sibling folders hold
 * binary assets referenced by relative paths such as `assets/cover.png`. Because every
 * reference is relative and no field holds an absolute path, wrapping the current JSON into
 * `document.json` inside a zip stays a backward-compatible change: a reader first tries to
 * open the file as plain JSON and falls back to the container.
 */

/** Identifier of the file format written into every document. */
export const ROSENZU_FORMAT = 'rosenzu';

/** Schema version understood by this build. Migrations upgrade older files to it. */
export const SCHEMA_VERSION = 1;

export const MILESTONE_STATUSES = ['planned', 'in_progress', 'done', 'blocked'] as const;

export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

/** Task priority is optional: a task without the field simply has no flag on its card. */
export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Ids are opaque strings; they only have to be non-empty and unique inside a document. */
const idSchema = z.string().min(1, 'Идентификатор не может быть пустым').max(128);

const optionalString = (max: number) =>
  z.preprocess((value) => (value === null ? undefined : value), z.string().max(max).optional());

const milestoneShape = z.object({
  id: idSchema,
  title: z.string().max(200, 'Название этапа не должно быть длиннее 200 символов'),
  /** Planned date in `YYYY-MM-DD`, or omitted. */
  date: z.preprocess(
    (value) => (value === null ? undefined : value),
    z
      .string()
      .refine(
        (value) => value === '' || ISO_DATE_PATTERN.test(value),
        'Дата должна быть в формате ГГГГ-ММ-ДД',
      )
      .optional(),
  ),
  status: z.enum(MILESTONE_STATUSES, {
    errorMap: () => ({
      message: `Статус этапа должен быть одним из: ${MILESTONE_STATUSES.join(', ')}`,
    }),
  }),
  description: optionalString(2000),
});

/**
 * A checklist item of a task. Subtasks are stored inside the task, so a task and its steps
 * always travel together in one file and cannot drift apart.
 */
const subtaskShape = z.object({
  id: idSchema,
  title: z.string().max(200, 'Название подзадачи не должно быть длиннее 200 символов'),
  done: z.boolean(),
});

const prioritySchema = z.preprocess(
  (value) => (value === null ? undefined : value),
  z
    .enum(TASK_PRIORITIES, {
      errorMap: () => ({
        message: `Приоритет задачи должен быть одним из: ${TASK_PRIORITIES.join(', ')}`,
      }),
    })
    .optional(),
);

const taskShape = z.object({
  id: idSchema,
  milestoneId: idSchema,
  title: z.string().max(200, 'Название задачи не должно быть длиннее 200 символов'),
  /** Integer percentage, 0..100. */
  progress: z
    .number()
    .int('Прогресс задачи должен быть целым числом')
    .min(0, 'Прогресс не может быть меньше 0')
    .max(100, 'Прогресс не может быть больше 100'),
  /** Absolute canvas position of the task card (top-left corner), in canvas units. */
  x: z.number().finite('Координата X должна быть числом'),
  y: z.number().finite('Координата Y должна быть числом'),
  notes: optionalString(10_000),
  /** Checklist shown on the card; progress follows it while the list is not empty. */
  subtasks: z
    .array(subtaskShape.passthrough())
    .max(200, 'В задаче слишком много подзадач')
    .optional(),
  /** Optional flag in the card footer. */
  priority: prioritySchema,
});

const linkShape = z.object({
  id: idSchema,
  from: idSchema,
  to: idSchema,
});

const documentShape = z.object({
  format: z.literal(ROSENZU_FORMAT, {
    errorMap: () => ({ message: `Поле "format" должно быть "${ROSENZU_FORMAT}"` }),
  }),
  version: z.number().int().min(0),
  title: z.string().max(200, 'Название карты не должно быть длиннее 200 символов'),
  createdAt: z.string(),
  updatedAt: z.string(),
  milestones: z.array(milestoneShape.passthrough()),
  tasks: z.array(taskShape.passthrough()),
  links: z.array(linkShape.passthrough()),
});

export const MilestoneSchema = milestoneShape.passthrough();
export const SubtaskSchema = subtaskShape.passthrough();
export const TaskSchema = taskShape.passthrough();
export const LinkSchema = linkShape.passthrough();
export const RoadmapDocumentSchema = documentShape.passthrough();

export type Milestone = z.infer<typeof milestoneShape>;
export type Subtask = z.infer<typeof subtaskShape>;
export type Task = z.infer<typeof taskShape>;
export type Link = z.infer<typeof linkShape>;
export type RoadmapDocument = z.infer<typeof documentShape>;

/** A task is "done" only at 100 percent; anything below counts as work in progress. */
export function isTaskDone(task: Task): boolean {
  return task.progress >= 100;
}

/** Subtasks of a task, or an empty list: files without a checklist do not store the field. */
export function subtasksOf(task: Task): Subtask[] {
  return task.subtasks ?? [];
}

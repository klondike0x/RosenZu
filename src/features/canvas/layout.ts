import { tasksOfMilestone } from '@/features/file/progress';
import type { RoadmapDocument, Task } from '@/features/file/schema';

/**
 * Canvas geometry. Milestones do not store a position in the `.rosenzu` file: their frame is
 * derived from the bounding box of their tasks. That keeps the file format small and makes it
 * impossible to save a milestone frame that does not wrap its own tasks.
 */

/** Card width follows the reference task card: a wide column with roomy line lengths. */
export const TASK_WIDTH = 384;
export const TASK_VERTICAL_GAP = 24;
/**
 * A milestone is a layout group, not a box: the reference card stands on the canvas by itself.
 * The group keeps a narrow padding around its cards and a caption strip above them, which is
 * the only place where the stage can be grabbed and managed.
 */
export const FRAME_PADDING = 24;
export const FRAME_GAP = 32;
export const EMPTY_FRAME_WIDTH = TASK_WIDTH;
export const EMPTY_FRAME_HEIGHT = 200;
export const GRID_SIZE = 8;

/*
 * Vertical rhythm of the task card, in CSS pixels. The card is a fixed-size box so the milestone
 * frame maths stay exact, but the box height follows its content: a card with a long checklist is
 * tall, an empty one stays compact like the reference. Keep these numbers in sync with the
 * Tailwind classes in `TaskCard.tsx`; a mismatch shows up as a gap or a clipped row.
 */
const CARD_PADDING = 18; // p-[18px]
const CARD_GAP = 12; // gap-3 between the card blocks
const CARD_HEADER_HEIGHT = 22; // milestone eyebrow and the status pill
const CARD_TITLE_HEIGHT = 48; // two lines of 17px/24px, the title is clamped to two
const CARD_NOTES_LINE = 20; // 13px text with a 20px line box
const CARD_NOTES_MAX_LINES = 4;
const CARD_PROGRESS_HEIGHT = 16; // the progress bar row with its counter
const CARD_SUBTASK_ROW = 30; // one checklist row
const CARD_LIST_GAP = 4; // gap-1 between the checklist and the add row
const CARD_ADD_HEIGHT = 24; // the "add subtask" row
const CARD_FOOTER_HEIGHT = 32; // the date and priority row above a hairline
const CARD_MIN_HEIGHT = 240;
const CARD_MAX_HEIGHT = 720;
const NOTES_CHARS_PER_LINE = 48;

/**
 * Height of a task card for its content.
 *
 * The reference card is not a fixed tile: a short task is a compact card, a task with a long
 * checklist grows. Estimating the height here, in the same module that lays out the frames, keeps
 * the frame, the drag targets and the card itself on one set of numbers.
 */
export function taskCardHeight(task: Task): number {
  const notes = task.notes?.trim() ?? '';
  const notesLines = notes
    ? Math.min(CARD_NOTES_MAX_LINES, Math.ceil(notes.length / NOTES_CHARS_PER_LINE))
    : 0;
  const subtasks = task.subtasks?.length ?? 0;
  // header, title, optional notes, progress, checklist block, footer
  const blocks = notesLines > 0 ? 6 : 5;
  const checklist =
    subtasks > 0 ? subtasks * CARD_SUBTASK_ROW + CARD_LIST_GAP + CARD_ADD_HEIGHT : CARD_ADD_HEIGHT;

  const height =
    CARD_PADDING * 2 +
    CARD_GAP * (blocks - 1) +
    CARD_HEADER_HEIGHT +
    CARD_TITLE_HEIGHT +
    notesLines * CARD_NOTES_LINE +
    CARD_PROGRESS_HEIGHT +
    checklist +
    CARD_FOOTER_HEIGHT;

  return Math.min(CARD_MAX_HEIGHT, Math.max(CARD_MIN_HEIGHT, height));
}

export interface MilestoneFrame {
  milestoneId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

interface PlacedCard extends Point {
  height: number;
}

export function snapToGrid(value: number, grid: number = GRID_SIZE): number {
  return Math.round(value / grid) * grid;
}

/**
 * Frames for milestones that own tasks wrap those tasks with a header.
 * Milestones without tasks are laid out in a row below everything else, in document order.
 */
export function computeMilestoneFrames(doc: RoadmapDocument): MilestoneFrame[] {
  const occupied: MilestoneFrame[] = [];
  const empty: string[] = [];

  for (const milestone of doc.milestones) {
    const tasks = tasksOfMilestone(doc, milestone.id);
    if (tasks.length === 0) {
      empty.push(milestone.id);
      continue;
    }

    const minX = Math.min(...tasks.map((task) => task.x));
    const minY = Math.min(...tasks.map((task) => task.y));
    const maxX = Math.max(...tasks.map((task) => task.x + TASK_WIDTH));
    const maxY = Math.max(...tasks.map((task) => task.y + taskCardHeight(task)));

    occupied.push({
      milestoneId: milestone.id,
      x: minX - FRAME_PADDING,
      y: minY - FRAME_PADDING,
      width: maxX - minX + FRAME_PADDING * 2,
      height: maxY - minY + FRAME_PADDING * 2,
    });
  }

  const bottom =
    occupied.length > 0
      ? Math.max(...occupied.map((frame) => frame.y + frame.height)) + FRAME_GAP
      : 0;

  const emptyFrames: MilestoneFrame[] = empty.map((milestoneId, index) => ({
    milestoneId,
    x: index * (EMPTY_FRAME_WIDTH + FRAME_GAP),
    y: bottom,
    width: EMPTY_FRAME_WIDTH,
    height: EMPTY_FRAME_HEIGHT,
  }));

  return [...occupied, ...emptyFrames];
}

/** True when a card would cover an already placed card. */
function overlaps(card: PlacedCard, other: PlacedCard): boolean {
  const sharesColumn = card.x < other.x + TASK_WIDTH && other.x < card.x + TASK_WIDTH;
  const sharesRow = card.y < other.y + other.height && other.y < card.y + card.height;
  return sharesColumn && sharesRow;
}

/**
 * Lowest position at or below `task.y` where the card does not cover an already placed card.
 * Cards are placed from the top, so one pass downwards is enough.
 */
function freeSlotY(task: Task, placed: readonly PlacedCard[]): number {
  const height = taskCardHeight(task);
  let y = task.y;
  for (const other of placed) {
    if (overlaps({ x: task.x, y, height }, other)) y = other.y + other.height + TASK_VERTICAL_GAP;
  }
  return y;
}

/**
 * Pushes apart task cards that would be drawn on top of each other, and keeps everything else.
 *
 * Files store absolute coordinates, so a change of the card size makes cards saved by an older
 * build overlap. Repairing the geometry on open is the least surprising fix: the order of cards
 * inside a column and the columns themselves stay as the author arranged them, only the
 * vertical offsets that would hide a card change. Cards that already have room are untouched,
 * and a deliberate overlap made later in the session is not fought: the repair only runs once,
 * when a document is opened.
 */
export function relaxTaskOverlaps(doc: RoadmapDocument): RoadmapDocument {
  const tasks = doc.tasks.map((task) => ({ ...task }));
  // Sorting by the current position keeps the author's order for cards stacked at the same y.
  const order = [...tasks].sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: PlacedCard[] = [];
  let changed = false;

  for (const task of order) {
    const y = freeSlotY(task, placed);
    if (y !== task.y) {
      task.y = y;
      changed = true;
    }
    placed.push({ x: task.x, y: task.y, height: taskCardHeight(task) });
  }

  return changed ? { ...doc, tasks } : doc;
}

/** Position for a task added without an explicit drop point. */
export function computeNextTaskPosition(doc: RoadmapDocument, milestoneId: string): Point {
  const tasks = tasksOfMilestone(doc, milestoneId);

  if (tasks.length > 0) {
    const lowest = tasks.reduce((lowestTask, task) => (task.y > lowestTask.y ? task : lowestTask));
    return {
      x: snapToGrid(lowest.x),
      y: snapToGrid(lowest.y + taskCardHeight(lowest) + TASK_VERTICAL_GAP),
    };
  }

  const frame = computeMilestoneFrames(doc).find(
    (candidate) => candidate.milestoneId === milestoneId,
  );

  if (frame) {
    return {
      x: snapToGrid(frame.x + FRAME_PADDING),
      y: snapToGrid(frame.y + FRAME_PADDING),
    };
  }

  return { x: 0, y: 0 };
}

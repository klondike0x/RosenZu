import { create } from 'zustand';
import { computeNextTaskPosition, relaxTaskOverlaps, snapToGrid } from '@/features/canvas/layout';
import { createEmptyDocument, createId } from '@/features/file/document';
import { computeSubtaskStats } from '@/features/file/progress';
import type {
  Link,
  Milestone,
  MilestoneStatus,
  RoadmapDocument,
  Subtask,
  Task,
  TaskPriority,
} from '@/features/file/schema';
import { pushHistory, redoHistory, undoHistory } from './history';

export type Selection =
  | { kind: 'milestone'; id: string }
  | { kind: 'task'; id: string }
  | { kind: 'link'; id: string }
  | null;

export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export interface MilestoneDraft {
  title?: string;
  /** `null` clears the planned date. */
  date?: string | null;
  status?: MilestoneStatus;
  description?: string;
}

export interface TaskDraft {
  title?: string;
  progress?: number;
  notes?: string;
  milestoneId?: string;
  /** `null` clears the priority. */
  priority?: TaskPriority | null;
}

export interface SubtaskDraft {
  title?: string;
  done?: boolean;
}

export interface AddLinkResult {
  ok: boolean;
  error?: string;
  id?: string;
}

export interface RoadmapActions {
  newDocument(title?: string): void;
  loadDocument(doc: RoadmapDocument, filePath: string | null): void;
  setDocumentTitle(title: string): void;
  setSelection(selection: Selection): void;
  addMilestone(draft?: MilestoneDraft): string;
  updateMilestone(id: string, patch: MilestoneDraft): void;
  removeMilestone(id: string): void;
  addTask(milestoneId: string, position?: { x: number; y: number }): string;
  updateTask(id: string, patch: TaskDraft): void;
  /** Adds a checklist item and returns its id, or null for an empty title. */
  addSubtask(taskId: string, title: string): string | null;
  updateSubtask(taskId: string, subtaskId: string, patch: SubtaskDraft): void;
  removeSubtask(taskId: string, subtaskId: string): void;
  /** Applies a new order by ids; items missing from the list keep their relative order at the end. */
  setSubtaskOrder(taskId: string, ids: string[]): void;
  /** `null` clears the priority. */
  setTaskPriority(taskId: string, priority: TaskPriority | null): void;
  removeTask(id: string): void;
  /** Live drag update: never creates a history entry, the gesture owns the history step. */
  setTaskPosition(id: string, x: number, y: number): void;
  /** Drags a milestone frame by shifting all of its tasks by the same offset. */
  moveMilestoneTasks(id: string, dx: number, dy: number): void;
  addLink(from: string, to: string): AddLinkResult;
  removeLink(id: string): void;
  deleteSelection(): void;
  undo(): void;
  redo(): void;
  beginGesture(): void;
  endGesture(): void;
  markSaving(): void;
  /** `nextPath === undefined` keeps the current path, a string replaces it, `null` detaches it. */
  markSaved(nextPath?: string | null): void;
  markSaveError(message: string): void;
  dismissSaveError(): void;
}

export interface RoadmapState extends RoadmapActions {
  doc: RoadmapDocument;
  past: RoadmapDocument[];
  future: RoadmapDocument[];
  selection: Selection;
  filePath: string | null;
  isDirty: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  saveError: string | null;
  /** Snapshot taken when a drag or slider gesture starts, used to group it into one undo step. */
  gestureBaseline: RoadmapDocument | null;
}

type DataState = Omit<RoadmapState, keyof RoadmapActions>;

function createInitialData(): DataState {
  return {
    doc: createEmptyDocument('Новая карта'),
    past: [],
    future: [],
    selection: null,
    filePath: null,
    isDirty: false,
    saveStatus: 'idle',
    lastSavedAt: null,
    saveError: null,
    gestureBaseline: null,
  };
}

/** Selection is dropped as soon as it points at something that no longer exists. */
function pruneSelection(doc: RoadmapDocument, selection: Selection): Selection {
  if (!selection) return null;
  if (selection.kind === 'milestone') {
    return doc.milestones.some((milestone) => milestone.id === selection.id) ? selection : null;
  }
  if (selection.kind === 'task') {
    return doc.tasks.some((task) => task.id === selection.id) ? selection : null;
  }
  return doc.links.some((link) => link.id === selection.id) ? selection : null;
}

function documentsEqual(a: RoadmapDocument, b: RoadmapDocument): boolean {
  if (a === b) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Checklist of a task: files without subtasks simply do not store the field. */
function subtaskList(task: Task): Subtask[] {
  return task.subtasks ?? [];
}

/**
 * Writes a new checklist into a task. While the list is not empty the stored progress follows
 * it, so the card, the milestone progress and the file always agree. An empty checklist keeps
 * the last value: the user may have set the progress by hand before removing the steps.
 */
function withSubtasks(task: Task, subtasks: Subtask[]): Task {
  const next: Task = { ...task };
  if (subtasks.length === 0) {
    delete next.subtasks;
    return next;
  }
  next.subtasks = subtasks;
  next.progress = computeSubtaskStats(subtasks).progress;
  return next;
}

export const useRoadmapStore = create<RoadmapState>()((set, get) => {
  /**
   * Single write path for the document: keeps the undo stack consistent and clears the
   * selection when the selected entity disappeared. `history: false` is used by live drags.
   */
  const commitDoc = (
    updater: (doc: RoadmapDocument) => RoadmapDocument,
    options: { history?: boolean } = {},
  ): void => {
    set((state) => {
      const next = updater(state.doc);
      if (next === state.doc) return {};

      const selection = pruneSelection(next, state.selection);

      if (options.history === false) {
        return { doc: next, selection, isDirty: true, saveStatus: 'dirty', saveError: null };
      }

      // While a gesture (drag, slider, focused field) is open, live changes stay out of the
      // history: `endGesture` records the whole gesture as a single undo step, so typing
      // "Hello" is one entry instead of five.
      if (state.gestureBaseline) {
        return { doc: next, selection, isDirty: true, saveStatus: 'dirty', saveError: null };
      }

      const history = pushHistory(
        { past: state.past, present: state.doc, future: state.future },
        next,
      );

      return {
        doc: history.present,
        past: history.past,
        future: history.future,
        selection,
        isDirty: true,
        saveStatus: 'dirty',
        saveError: null,
      };
    });
  };

  return {
    ...createInitialData(),

    newDocument: (title = 'Новая карта') => {
      set({ ...createInitialData(), doc: createEmptyDocument(title) });
    },

    loadDocument: (doc, filePath) => {
      // A file saved by an older build may hold coordinates for smaller cards.
      const repaired = relaxTaskOverlaps(doc);
      set({ ...createInitialData(), doc: repaired, filePath, saveStatus: 'idle' });
    },

    setDocumentTitle: (title) => {
      commitDoc((doc) => (doc.title === title ? doc : { ...doc, title }));
    },

    setSelection: (selection) => {
      // Switching nodes closes any open edit gesture, so its history entry is not lost.
      if (get().gestureBaseline) get().endGesture();
      set({ selection });
    },

    addMilestone: (draft = {}) => {
      const id = createId('m');
      const milestone: Milestone = {
        id,
        title: draft.title?.trim() || 'Новый этап',
        status: draft.status ?? 'planned',
      };
      if (draft.date) milestone.date = draft.date;
      if (draft.description) milestone.description = draft.description;

      commitDoc((doc) => ({ ...doc, milestones: [...doc.milestones, milestone] }));
      set({ selection: { kind: 'milestone', id } });
      return id;
    },

    updateMilestone: (id, patch) => {
      commitDoc((doc) => ({
        ...doc,
        milestones: doc.milestones.map((milestone) => {
          if (milestone.id !== id) return milestone;
          const next: Milestone = { ...milestone };
          if (patch.title !== undefined) next.title = patch.title;
          if (patch.status !== undefined) next.status = patch.status;
          if (patch.description !== undefined) next.description = patch.description;
          if (patch.date !== undefined) {
            if (patch.date === null || patch.date === '') delete next.date;
            else next.date = patch.date;
          }
          return next;
        }),
      }));
    },

    removeMilestone: (id) => {
      commitDoc((doc) => {
        if (!doc.milestones.some((milestone) => milestone.id === id)) return doc;
        const removedTaskIds = new Set(
          doc.tasks.filter((task) => task.milestoneId === id).map((task) => task.id),
        );
        return {
          ...doc,
          milestones: doc.milestones.filter((milestone) => milestone.id !== id),
          tasks: doc.tasks.filter((task) => !removedTaskIds.has(task.id)),
          links: doc.links.filter(
            (link) => !removedTaskIds.has(link.from) && !removedTaskIds.has(link.to),
          ),
        };
      });
    },

    addTask: (milestoneId, position) => {
      const id = createId('t');
      const point = position
        ? { x: snapToGrid(position.x), y: snapToGrid(position.y) }
        : computeNextTaskPosition(get().doc, milestoneId);

      const task: Task = {
        id,
        milestoneId,
        title: 'Новая задача',
        progress: 0,
        x: point.x,
        y: point.y,
        notes: '',
      };

      commitDoc((doc) => ({ ...doc, tasks: [...doc.tasks, task] }));
      set({ selection: { kind: 'task', id } });
      return id;
    },

    updateTask: (id, patch) => {
      commitDoc((doc) => ({
        ...doc,
        tasks: doc.tasks.map((task) => {
          if (task.id !== id) return task;
          const next: Task = { ...task };
          if (patch.title !== undefined) next.title = patch.title;
          if (patch.progress !== undefined) next.progress = clampPercent(patch.progress);
          if (patch.notes !== undefined) next.notes = patch.notes;
          if (patch.milestoneId !== undefined) next.milestoneId = patch.milestoneId;
          if (patch.priority !== undefined) {
            if (patch.priority === null) delete next.priority;
            else next.priority = patch.priority;
          }
          return next;
        }),
      }));
    },

    addSubtask: (taskId, title) => {
      const trimmed = title.trim();
      if (!trimmed) return null;
      if (!get().doc.tasks.some((task) => task.id === taskId)) return null;

      const id = createId('s');
      const subtask: Subtask = { id, title: trimmed, done: false };
      commitDoc((doc) => ({
        ...doc,
        tasks: doc.tasks.map((task) =>
          task.id === taskId ? withSubtasks(task, [...subtaskList(task), subtask]) : task,
        ),
      }));
      return id;
    },

    updateSubtask: (taskId, subtaskId, patch) => {
      commitDoc((doc) => ({
        ...doc,
        tasks: doc.tasks.map((task) => {
          if (task.id !== taskId) return task;

          let changed = false;
          const subtasks = subtaskList(task).map((subtask) => {
            if (subtask.id !== subtaskId) return subtask;
            changed = true;
            const next: Subtask = { ...subtask };
            if (patch.title !== undefined) next.title = patch.title;
            if (patch.done !== undefined) next.done = patch.done;
            return next;
          });

          return changed ? withSubtasks(task, subtasks) : task;
        }),
      }));
    },

    removeSubtask: (taskId, subtaskId) => {
      commitDoc((doc) => ({
        ...doc,
        tasks: doc.tasks.map((task) => {
          if (task.id !== taskId) return task;
          const subtasks = subtaskList(task);
          if (!subtasks.some((subtask) => subtask.id === subtaskId)) return task;
          return withSubtasks(
            task,
            subtasks.filter((subtask) => subtask.id !== subtaskId),
          );
        }),
      }));
    },

    setSubtaskOrder: (taskId, ids) => {
      commitDoc((doc) => ({
        ...doc,
        tasks: doc.tasks.map((task) => {
          if (task.id !== taskId) return task;
          const subtasks = subtaskList(task);
          if (subtasks.length < 2) return task;

          const byId = new Map(subtasks.map((subtask) => [subtask.id, subtask]));
          const ordered: Subtask[] = [];
          for (const id of ids) {
            const subtask = byId.get(id);
            if (!subtask) continue;
            ordered.push(subtask);
            byId.delete(id);
          }
          // Items the caller did not mention keep their relative order at the end.
          for (const subtask of subtasks) {
            if (byId.has(subtask.id)) ordered.push(subtask);
          }

          const unchanged =
            ordered.length === subtasks.length &&
            ordered.every((subtask, index) => subtask.id === subtasks[index]!.id);
          return unchanged ? task : withSubtasks(task, ordered);
        }),
      }));
    },

    setTaskPriority: (taskId, priority) => {
      commitDoc((doc) => ({
        ...doc,
        tasks: doc.tasks.map((task) => {
          if (task.id !== taskId) return task;
          if ((task.priority ?? null) === priority) return task;
          const next: Task = { ...task };
          if (priority === null) delete next.priority;
          else next.priority = priority;
          return next;
        }),
      }));
    },

    removeTask: (id) => {
      commitDoc((doc) => {
        if (!doc.tasks.some((task) => task.id === id)) return doc;
        return {
          ...doc,
          tasks: doc.tasks.filter((task) => task.id !== id),
          // A task never leaves dangling links behind.
          links: doc.links.filter((link) => link.from !== id && link.to !== id),
        };
      });
    },

    setTaskPosition: (id, x, y) => {
      commitDoc(
        (doc) => {
          const task = doc.tasks.find((candidate) => candidate.id === id);
          if (!task) return doc;
          const snappedX = snapToGrid(x);
          const snappedY = snapToGrid(y);
          if (task.x === snappedX && task.y === snappedY) return doc;
          return {
            ...doc,
            tasks: doc.tasks.map((candidate) =>
              candidate.id === id ? { ...candidate, x: snappedX, y: snappedY } : candidate,
            ),
          };
        },
        { history: false },
      );
    },

    moveMilestoneTasks: (id, dx, dy) => {
      if (dx === 0 && dy === 0) return;
      commitDoc(
        (doc) => ({
          ...doc,
          tasks: doc.tasks.map((task) =>
            task.milestoneId === id
              ? { ...task, x: snapToGrid(task.x + dx), y: snapToGrid(task.y + dy) }
              : task,
          ),
        }),
        { history: false },
      );
    },

    addLink: (from, to) => {
      const { doc } = get();
      const hasFrom = doc.tasks.some((task) => task.id === from);
      const hasTo = doc.tasks.some((task) => task.id === to);

      if (!hasFrom || !hasTo) {
        return { ok: false, error: 'Связь возможна только между двумя существующими задачами.' };
      }
      if (from === to) {
        return { ok: false, error: 'Задачу нельзя связать с самой собой.' };
      }
      const duplicate = doc.links.some(
        (link) => (link.from === from && link.to === to) || (link.from === to && link.to === from),
      );
      if (duplicate) {
        return { ok: false, error: 'Такая связь уже есть.' };
      }

      const id = createId('l');
      const link: Link = { id, from, to };
      commitDoc((current) => ({ ...current, links: [...current.links, link] }));
      return { ok: true, id };
    },

    removeLink: (id) => {
      commitDoc((doc) => {
        if (!doc.links.some((link) => link.id === id)) return doc;
        return { ...doc, links: doc.links.filter((link) => link.id !== id) };
      });
    },

    deleteSelection: () => {
      const { selection, removeMilestone, removeTask, removeLink } = get();
      if (!selection) return;
      if (selection.kind === 'milestone') removeMilestone(selection.id);
      else if (selection.kind === 'task') removeTask(selection.id);
      else removeLink(selection.id);
    },

    undo: () => {
      set((state) => {
        const history = undoHistory({
          past: state.past,
          present: state.doc,
          future: state.future,
        });
        if (history.present === state.doc) return {};
        return {
          doc: history.present,
          past: history.past,
          future: history.future,
          selection: pruneSelection(history.present, state.selection),
          gestureBaseline: null,
          isDirty: true,
          saveStatus: 'dirty',
          saveError: null,
        };
      });
    },

    redo: () => {
      set((state) => {
        const history = redoHistory({
          past: state.past,
          present: state.doc,
          future: state.future,
        });
        if (history.present === state.doc) return {};
        return {
          doc: history.present,
          past: history.past,
          future: history.future,
          selection: pruneSelection(history.present, state.selection),
          gestureBaseline: null,
          isDirty: true,
          saveStatus: 'dirty',
          saveError: null,
        };
      });
    },

    beginGesture: () => {
      if (!get().gestureBaseline) {
        set({ gestureBaseline: get().doc });
      }
    },

    endGesture: () => {
      const { gestureBaseline, doc, past, future } = get();
      if (!gestureBaseline) return;

      if (documentsEqual(gestureBaseline, doc)) {
        set({ gestureBaseline: null });
        return;
      }

      const history = pushHistory({ past, present: gestureBaseline, future }, doc);
      set({
        past: history.past,
        future: history.future,
        doc: history.present,
        gestureBaseline: null,
        isDirty: true,
        saveStatus: 'dirty',
      });
    },

    markSaving: () => {
      set({ saveStatus: 'saving', saveError: null });
    },

    markSaved: (nextPath) => {
      set((state) => ({
        filePath: nextPath === undefined ? state.filePath : nextPath,
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: new Date().toISOString(),
        saveError: null,
      }));
    },

    markSaveError: (message) => {
      set({ saveStatus: 'error', saveError: message });
    },

    dismissSaveError: () => {
      set({ saveError: null, saveStatus: 'dirty' });
    },
  };
});

/** Test helper: restores a clean store while keeping the actions. */
export function resetRoadmapStore(): void {
  useRoadmapStore.setState({ ...createInitialData() });
}

export const selectCanUndo = (state: RoadmapState): boolean => state.past.length > 0;
export const selectCanRedo = (state: RoadmapState): boolean => state.future.length > 0;

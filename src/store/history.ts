/**
 * Undo/redo as a pure function over an immutable snapshot triple.
 * The store owns the snapshots; this module owns the rules, which keeps them testable
 * without React or Zustand.
 */

export const DEFAULT_HISTORY_LIMIT = 100;

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(present: T): HistoryState<T> {
  return { past: [], present, future: [] };
}

/**
 * Records `next` as the new present. Identical references are ignored, so no-op updates
 * never create an undo step. Reverting with undo clears `future`, as usual.
 */
export function pushHistory<T>(
  history: HistoryState<T>,
  next: T,
  limit: number = DEFAULT_HISTORY_LIMIT,
): HistoryState<T> {
  if (Object.is(next, history.present)) return history;

  const past = [...history.past, history.present];
  const trimmed = past.length > limit ? past.slice(past.length - limit) : past;

  return { past: trimmed, present: next, future: [] };
}

export function undoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.past.length === 0) return history;

  const previous = history.past[history.past.length - 1] as T;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.future.length === 0) return history;

  const next = history.future[0] as T;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export function canUndo<T>(history: HistoryState<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: HistoryState<T>): boolean {
  return history.future.length > 0;
}

export function historyDepth<T>(history: HistoryState<T>): number {
  return history.past.length;
}

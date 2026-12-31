import { describe, expect, it } from 'vitest';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from '@/store/history';

describe('history', () => {
  it('starts empty', () => {
    const history = createHistory('a');
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
  });

  it('records a new present and ignores identical references', () => {
    const first = pushHistory(createHistory({ value: 1 }), { value: 2 });
    expect(first.present).toEqual({ value: 2 });
    expect(first.past).toEqual([{ value: 1 }]);

    const same = pushHistory(first, first.present);
    expect(same).toBe(first);
  });

  it('undoes and redoes a step', () => {
    const pushed = pushHistory(pushHistory(createHistory('a'), 'b'), 'c');

    const undone = undoHistory(pushed);
    expect(undone.present).toBe('b');
    expect(canRedo(undone)).toBe(true);

    const redone = redoHistory(undone);
    expect(redone.present).toBe('c');
    expect(redone.future).toEqual([]);
  });

  it('does nothing at the ends of the stack', () => {
    const history = createHistory('only');
    expect(undoHistory(history)).toBe(history);
    expect(redoHistory(history)).toBe(history);
  });

  it('clears the redo stack when a new change is recorded after undo', () => {
    const undone = undoHistory(pushHistory(pushHistory(createHistory('a'), 'b'), 'c'));
    const branched = pushHistory(undone, 'd');

    expect(branched.present).toBe('d');
    expect(branched.future).toEqual([]);
  });

  it('drops the oldest entries beyond the limit', () => {
    let history = createHistory(0);
    for (let index = 1; index <= 5; index += 1) {
      history = pushHistory(history, index, 3);
    }

    expect(history.past).toEqual([2, 3, 4]);
    expect(history.present).toBe(5);
  });
});

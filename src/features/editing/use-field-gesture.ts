import { useRoadmapStore } from '@/store/roadmapStore';

/**
 * Focus/blur grouping turns a whole editing session into a single undo step:
 * while a gesture is open the store keeps live changes out of history.
 *
 * Only focus handlers belong here. Pointer handlers would also fire for a plain click on
 * the field, closing the gesture on `pointerup` before the user types anything — the
 * slider in the properties panel opens its gesture directly instead.
 */
export function useFieldGesture() {
  const beginGesture = useRoadmapStore((state) => state.beginGesture);
  const endGesture = useRoadmapStore((state) => state.endGesture);

  return {
    onFocus: () => beginGesture(),
    onBlur: () => endGesture(),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') event.currentTarget.blur();
    },
  };
}

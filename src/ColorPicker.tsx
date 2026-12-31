import { useLayoutEffect, useRef } from 'react';

// Let the native picker preview every input, but only commit its final change.
export function ColorPicker({
  value,
  commit,
  title,
}: {
  value: string;
  commit: (color: string) => void;
  title?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const input = ref.current!;
    input.value = value;
    const change = () => commit(input.value);
    input.addEventListener('change', change);
    return () => input.removeEventListener('change', change);
  }, [value, commit]);
  return <input ref={ref} type="color" aria-label={title} title={title} defaultValue={value} />;
}

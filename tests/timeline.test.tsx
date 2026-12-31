import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Timeline } from '@/Navigation';
it('groups deadlines, ignores undated stages and cycles through matching stages', () => {
  const focus = vi.fn();
  const items = [
    { id: 'one', title: 'Начало', deadline: '2026-10-25' },
    { id: 'two', title: 'Тест', deadline: '2026-10-25' },
    { id: 'none', title: 'Позже' },
  ];
  const { rerender } = render(<Timeline items={items} focus={focus} finished={new Set(['one'])} />);
  const tick = screen.getByRole('button');
  expect(tick).not.toHaveClass('complete');
  for (let i = 0; i < 3; i++) fireEvent.click(tick);
  expect(focus.mock.calls).toEqual([['one'], ['two'], ['one']]);
  rerender(<Timeline items={items} focus={focus} finished={new Set(['one', 'two'])} />);
  expect(tick).toHaveClass('complete');
  rerender(<Timeline items={[]} focus={focus} finished={new Set()} />);
  expect(screen.queryByRole('group')).toBeNull();
});

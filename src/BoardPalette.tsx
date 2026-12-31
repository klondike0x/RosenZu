import { tr } from '@/i18n';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import * as Switch from '@radix-ui/react-switch';

import { ColorPicker } from './ColorPicker';

import { initial, presets, type Palette, type PaletteRef, apply } from './board-theme';
export function BoardPalette({ session }: { session: PaletteRef }) {
  const [p, show] = useState(session.current);
  function update(next: Palette) {
    session.current = next;
    show(next);
    apply(next);
  }
  function switchMode(next: Palette, button: HTMLElement) {
    if (
      next.theme === p.theme ||
      !document.startViewTransition ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      update(next);
      return;
    }
    const rect = button.getBoundingClientRect();
    document.documentElement.style.setProperty('--reveal-x', rect.x + rect.width / 2 + 'px');
    document.documentElement.style.setProperty('--reveal-y', rect.y + rect.height / 2 + 'px');
    document.startViewTransition(() => flushSync(() => update(next)));
  }
  return (
    <section className="palette">
      <div>
        <strong>{tr('Оформление')}</strong>
        <button onClick={(e) => switchMode(initial, e.currentTarget)}>{tr('Сбросить')}</button>
      </div>
      <p>{tr('До перезапуска программы')}</p>
      <div className="theme-choice" role="group" aria-label={tr('Тема')}>
        {(['dark', 'light'] as const).map((theme) => (
          <button
            key={theme}
            aria-pressed={p.theme === theme}
            onClick={(e) => switchMode({ ...p, theme }, e.currentTarget)}
          >
            {theme === 'dark' ? (
              <>
                <Moon />
                {tr('Тёмная')}
              </>
            ) : (
              <>
                <Sun />
                {tr('Светлая')}
              </>
            )}
          </button>
        ))}
      </div>
      <div className="swatches">
        {presets.map((preset) => (
          <button
            key={preset.name}
            title={tr(preset.name)}
            aria-label={tr(preset.name)}
            aria-pressed={p.accent === preset.accent && p[p.theme] === preset[p.theme]}
            style={{ background: preset.accent }}
            onClick={() => update({ ...p, ...preset })}
          />
        ))}
      </div>
      <label>
        {tr('Цвет акцента')}
        <ColorPicker value={p.accent} commit={(accent) => update({ ...p, accent })} />
      </label>
      <label>
        {tr('Фон холста')}
        <ColorPicker value={p[p.theme]} commit={(canvas) => update({ ...p, [p.theme]: canvas })} />
      </label>
      <label>
        {tr('Точки на холсте')}
        <Switch.Root
          className="pref-switch"
          checked={p.grid}
          aria-label={tr('Точки на холсте')}
          onCheckedChange={(grid) => update({ ...p, grid })}
        >
          <Switch.Thumb />
        </Switch.Root>
      </label>
    </section>
  );
}

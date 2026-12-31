import { useLayoutEffect, useRef, type MutableRefObject } from 'react';
import { applyTheme, type Theme } from './app/theme';
export const presets = [
  { name: 'Сирень', accent: '#a780f7', dark: '#0b080e', light: '#f5f3fa' },
  { name: 'Океан', accent: '#68b9ff', dark: '#060e19', light: '#edf5fc' },
  { name: 'Мята', accent: '#53dcb0', dark: '#071210', light: '#edf8f4' },
  { name: 'Персик', accent: '#ffad72', dark: '#160e0a', light: '#fff5ed' },
  { name: 'Роза', accent: '#fa89b3', dark: '#150a10', light: '#fff1f6' },
];
export const initial = { ...presets[0], grid: true, theme: 'dark' as Theme };
export type Palette = typeof initial;
export type PaletteRef = MutableRefObject<Palette>;

export function apply(p: Palette) {
  const root = document.documentElement;
  const canvas = p[p.theme];
  const light = p.theme === 'light';
  if (root.dataset.boardTheme !== p.theme) {
    applyTheme(p.theme);
    root.dataset.boardTheme = p.theme;
  }
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(p.accent.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  root.style.setProperty('--map-accent', p.accent);
  root.style.setProperty(
    '--accent-ink',
    0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff',
  );
  root.style.setProperty('--map-canvas', canvas);
  root.style.setProperty(
    '--map-grid',
    !p.grid
      ? 'transparent'
      : light
        ? '#cec9da'
        : p.accent === initial.accent && canvas === initial.dark
          ? '#34283e'
          : 'color-mix(in srgb,var(--map-accent) 24%,var(--map-canvas))',
  );
  root.toggleAttribute('data-tinted', light || p.accent !== initial.accent);
}

// The map does not subscribe to picker updates. The ref survives closing the dialog.
export function useBoardPalette() {
  const session = useRef(initial);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const prior = root.classList.contains('dark') ? 'dark' : 'light';
    apply(session.current);
    return () => {
      for (const key of [
        '--map-accent',
        '--map-canvas',
        '--map-grid',
        '--accent-ink',
        '--reveal-x',
        '--reveal-y',
      ])
        root.style.removeProperty(key);
      root.removeAttribute('data-tinted');
      delete root.dataset.boardTheme;
      applyTheme(prior);
    };
  }, []);
  return session;
}

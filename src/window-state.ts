import { availableMonitors, getCurrentWindow } from '@tauri-apps/api/window';
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';

const key = 'rosenzu.window';
type Bounds = { x: number; y: number; width: number; height: number; max: boolean };
export async function rememberWindow() {
  const win = getCurrentWindow();
  let bounds: Bounds | undefined;
  try {
    const old: Bounds = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      old &&
      [old.x, old.y, old.width, old.height].every(Number.isFinite) &&
      old.width >= 400 &&
      old.height >= 300
    ) {
      const monitors = await availableMonitors();
      const display = monitors.find(
        ({ position: p, size: s }) =>
          old.x + old.width > p.x + 100 &&
          old.x < p.x + s.width - 100 &&
          old.y >= p.y &&
          old.y < p.y + s.height - 50,
      );
      if (display) {
        const { position: p, size: s } = display.workArea;
        const width = Math.min(old.width, s.width),
          height = Math.min(old.height, s.height);
        if (!(await win.isMaximized())) {
          await win.setSize(new PhysicalSize(width, height));
          await win.setPosition(
            new PhysicalPosition(
              Math.min(Math.max(p.x, old.x), p.x + s.width - width),
              Math.min(Math.max(p.y, old.y), p.y + s.height - height),
            ),
          );
        }
        bounds = old;
        if (old.max) await win.maximize();
      }
    }
  } catch {
    localStorage.removeItem(key);
  }
  let timer: number | undefined;
  async function record() {
    if ((await win.isMinimized()) || (await win.isFullscreen())) return;
    const max = await win.isMaximized();
    if (!max || !bounds) {
      const [{ x, y }, { width, height }] = await Promise.all([
        win.outerPosition(),
        win.innerSize(),
      ]);
      bounds = { x, y, width, height, max };
    }
    localStorage.setItem(key, JSON.stringify({ ...bounds, max }));
  }
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void record(), 180);
  }
  const stop = await Promise.all([win.onMoved(schedule), win.onResized(schedule)]);
  schedule();
  return () => {
    window.clearTimeout(timer);
    stop.forEach((f) => f());
  };
}

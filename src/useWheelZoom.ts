import { useEffect, type RefObject } from 'react';
import { useReactFlow } from '@xyflow/react';
export function useWheelZoom(container: RefObject<HTMLElement>) {
  const flow = useReactFlow();
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let raf = 0,
      target = 1,
      x = 0,
      y = 0,
      last = 0;
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function frame(now: number) {
      const v = flow.getViewport();
      const step = 1 - Math.exp(-Math.max(1, now - last) / 65);
      last = now;
      const end = Math.abs(Math.log(target / v.zoom)) < 0.001;
      const zoom = end ? target : v.zoom * Math.pow(target / v.zoom, step);
      const k = zoom / v.zoom;
      void flow.setViewport({ x: x - (x - v.x) * k, y: y - (y - v.y) * k, zoom });
      raf = end ? 0 : requestAnimationFrame(frame);
    }
    function wheel(e: WheelEvent) {
      if (
        !e.deltaY ||
        !(e.target instanceof Element) ||
        e.target.closest('.overview,.timeline,.nowheel,textarea,select')
      )
        return;
      e.preventDefault();
      const rect = el!.getBoundingClientRect();
      x = e.clientX - rect.left;
      y = e.clientY - rect.top;
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      target = Math.max(
        0.05,
        Math.min(
          2,
          (raf ? target : flow.getZoom()) *
            Math.exp(-Math.max(-450, Math.min(450, delta)) * (e.ctrlKey ? 0.008 : 0.00165)),
        ),
      );
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }
    el.addEventListener('wheel', wheel, { passive: false, capture: true });
    el.addEventListener('pointerdown', stop, true);
    return () => {
      stop();
      el.removeEventListener('wheel', wheel, true);
      el.removeEventListener('pointerdown', stop, true);
    };
  }, [container, flow]);
}

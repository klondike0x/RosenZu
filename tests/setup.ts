import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

// jsdom doesn't lay out the zoom surface. A zero extent makes d3 interpolate 0/0.
const bounds = HTMLElement.prototype.getBoundingClientRect;
HTMLElement.prototype.getBoundingClientRect = function () {
  if (this.classList.contains('react-flow__renderer') || this.classList.contains('react-flow'))
    return new DOMRect(0, 0, 1200, 800);
  return bounds.call(this);
};

// jsdom lacks these browser APIs that React Flow and Radix rely on.
class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

class DOMMatrixReadOnlyStub {
  m22 = 1;
  constructor(_transform?: string) {}
}

if (!('ResizeObserver' in window)) {
  Object.defineProperty(window, 'ResizeObserver', { writable: true, value: ResizeObserverStub });
}

if (!('DOMMatrixReadOnly' in window)) {
  Object.defineProperty(window, 'DOMMatrixReadOnly', {
    writable: true,
    value: DOMMatrixReadOnlyStub,
  });
}

if (!('matchMedia' in window)) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

if (!('scrollTo' in window) || typeof window.scrollTo !== 'function') {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
}

// React Flow measures elements; jsdom reports zero size for everything.
Object.defineProperties(HTMLElement.prototype, {
  offsetWidth: { configurable: true, value: 1200 },
  offsetHeight: { configurable: true, value: 800 },
});

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

// Radix Select and DropdownMenu call the pointer capture API on pointerdown.
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}

if (!('structuredClone' in globalThis)) {
  Object.defineProperty(globalThis, 'structuredClone', {
    writable: true,
    value: <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T,
  });
}

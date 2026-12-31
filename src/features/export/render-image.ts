import { tr } from '@/i18n';
import { getNodesBounds, getViewportForBounds, type Node, type Rect } from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';

export type ExportFormat = 'png' | 'svg';

export interface RenderImageOptions {
  format: ExportFormat;
  /** Canvas background of the active theme. */
  background: string;
  width?: number;
  height?: number;
  pixelRatio?: number;
  /**
   * Bounds of the given nodes. `useReactFlow().getNodesBounds` knows the internal node
   * lookup and stays correct for sub flows, so the caller passes it in; the module-level
   * function is a fallback for plain node arrays.
   */
  getBounds?: (nodes: Node[]) => Rect;
}

const DEFAULT_WIDTH = 1920;
const DEFAULT_HEIGHT = 1080;

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) throw new Error(tr('Не удалось прочитать изображение для экспорта.'));
  const meta = dataUrl.slice(0, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);

  if (meta.includes('base64')) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  return new TextEncoder().encode(decodeURIComponent(payload));
}

/**
 * Renders the whole roadmap (not only the visible part) to an image.
 * The canvas viewport is cloned by `html-to-image`, so controls and the minimap,
 * which live outside `.react-flow__viewport`, never end up in the export.
 */
export async function renderRoadmapImage(
  nodes: Node[],
  options: RenderImageOptions,
): Promise<Uint8Array> {
  const viewportElement = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewportElement) {
    throw new Error(tr('Холст ещё не готов к экспорту. Попробуйте снова через секунду.'));
  }
  if (nodes.length === 0) {
    throw new Error(tr('На карте пока нет узлов — экспортировать нечего.'));
  }

  const width = options.width ?? DEFAULT_WIDTH;
  const height = options.height ?? DEFAULT_HEIGHT;
  const bounds = options.getBounds ? options.getBounds(nodes) : getNodesBounds(nodes);
  const viewport = getViewportForBounds(bounds, width, height, 0.001, 2, 0.05);

  const style = {
    width: `${width}px`,
    height: `${height}px`,
    transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
  };

  const shared = {
    width,
    height,
    backgroundColor: options.background,
    style,
    skipFonts: false,
  } as const;

  const dataUrl =
    options.format === 'png'
      ? await toPng(viewportElement, { ...shared, pixelRatio: options.pixelRatio ?? 2 })
      : await toSvg(viewportElement, shared);

  return dataUrlToBytes(dataUrl);
}

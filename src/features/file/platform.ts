/**
 * Platform layer for opening and saving files.
 *
 * In the desktop build (Tauri) the native dialog picks a path and the fs plugin reads or
 * writes exactly that file: the dialog adds the chosen path to the plugin scope, so no
 * broad folder permissions are needed. In a plain browser (useful for development and for
 * the UI checks in this repository) the same API is emulated with a file input and a
 * download, and no path is ever reported back.
 */

export type PlatformKind = 'tauri' | 'web';

export interface OpenedDocument {
  /** Absolute path in the desktop build, `null` when the file came from a browser input. */
  path: string | null;
  name: string;
  contents: string;
}

export interface FileService {
  readonly kind: PlatformKind;
  /** Shows an open dialog and returns the file contents, or `null` when cancelled. */
  openDocument(): Promise<OpenedDocument | null>;
  /** Overwrites an existing path (used by autosave and Ctrl+S). */
  writeText(path: string, contents: string): Promise<void>;
  /** Shows a save dialog; returns the chosen path (or `null` for a download). */
  saveDocumentAs(suggestedName: string, contents: string): Promise<{ path: string | null } | null>;
  /** Saves exported PNG/SVG; returns the chosen path or `null` for a download. */
  saveBinary(
    suggestedName: string,
    data: Uint8Array,
    extension: 'png' | 'svg',
  ): Promise<string | null>;
}

const DOCUMENT_FILTERS = [{ name: 'Карта RosenZu', extensions: ['rosenzu'] }];

export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}

export function fileBaseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? path;
}

function withExtension(name: string, extension: string): string {
  return name.toLowerCase().endsWith(`.${extension}`) ? name : `${name}.${extension}`;
}

function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // Revoke on the next tick so the browser has time to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function pickTextFile(): Promise<{ name: string; contents: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.rosenzu,application/json';

    const finish = (value: { name: string; contents: string } | null) => {
      input.remove();
      resolve(value);
    };

    input.addEventListener(
      'change',
      () => {
        const file = input.files?.[0];
        if (!file) {
          finish(null);
          return;
        }
        file
          .text()
          .then((contents) => finish({ name: file.name, contents }))
          .catch(() => finish(null));
      },
      { once: true },
    );

    // `cancel` is not implemented everywhere; the listener simply never fires elsewhere.
    input.addEventListener('cancel', () => finish(null), { once: true });

    input.click();
  });
}

const webFileService: FileService = {
  kind: 'web',

  async openDocument() {
    const picked = await pickTextFile();
    return picked ? { path: null, ...picked } : null;
  },

  async writeText() {
    throw new Error('Запись в файл доступна только в настольной версии RosenZu.');
  },

  async saveDocumentAs(suggestedName, contents) {
    downloadBlob(
      withExtension(suggestedName, 'rosenzu'),
      new Blob([contents], { type: 'application/json;charset=utf-8' }),
    );
    return { path: null };
  },

  async saveBinary(suggestedName, data, extension) {
    const mime = extension === 'svg' ? 'image/svg+xml' : 'image/png';
    const bytes = new Uint8Array(data);
    downloadBlob(withExtension(suggestedName, extension), new Blob([bytes], { type: mime }));
    return null;
  },
};

const tauriFileService: FileService = {
  kind: 'tauri',

  async openDocument() {
    const [{ open }, { readTextFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ]);

    const selection: unknown = await open({
      title: 'Открыть карту RosenZu',
      multiple: false,
      directory: false,
      filters: DOCUMENT_FILTERS,
    });

    const path =
      typeof selection === 'string'
        ? selection
        : Array.isArray(selection) && typeof selection[0] === 'string'
          ? selection[0]
          : null;

    if (!path) return null;

    const contents = await readTextFile(path);
    return { path, name: fileBaseName(path), contents };
  },

  async writeText(path, contents) {
    const { writeTextFile } = await import('@tauri-apps/plugin-fs');
    await writeTextFile(path, contents);
  },

  async saveDocumentAs(suggestedName, contents) {
    const [{ save }, { writeTextFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ]);

    const selection: unknown = await save({
      title: 'Сохранить карту RosenZu',
      defaultPath: withExtension(suggestedName, 'rosenzu'),
      filters: DOCUMENT_FILTERS,
    });

    if (typeof selection !== 'string' || !selection) return null;

    const path = withExtension(selection, 'rosenzu');
    await writeTextFile(path, contents);
    return { path };
  },

  async saveBinary(suggestedName, data, extension) {
    const [{ save }, { writeFile }] = await Promise.all([
      import('@tauri-apps/plugin-dialog'),
      import('@tauri-apps/plugin-fs'),
    ]);

    const selection: unknown = await save({
      title: 'Экспорт карты',
      defaultPath: withExtension(suggestedName, extension),
      filters: [
        {
          name: extension === 'svg' ? 'Векторное изображение' : 'Изображение PNG',
          extensions: [extension],
        },
      ],
    });

    if (typeof selection !== 'string' || !selection) return null;

    const path = withExtension(selection, extension);
    await writeFile(path, data);
    return path;
  },
};

let cached: FileService | null = null;

/** Returns the file service for the current runtime. */
export function getFileService(): FileService {
  if (!cached) {
    cached = isTauriRuntime() ? tauriFileService : webFileService;
  }
  return cached;
}

/** Test seam: lets tests substitute an in-memory service. */
export function setFileService(service: FileService | null): void {
  cached = service;
}

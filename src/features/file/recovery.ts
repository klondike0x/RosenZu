/**
 * Local recovery draft for documents that were never saved to a file.
 * Autosave writes it after every change so a crash cannot lose work; it is stored on the
 * machine (localStorage inside the WebView) and never sent anywhere.
 */

export const RECOVERY_STORAGE_KEY = 'rosenzu.recovery.v1';

export interface RecoveryDraft {
  savedAt: string;
  title: string;
  contents: string;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function writeRecoveryDraft(draft: RecoveryDraft): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // A full or disabled storage should never break editing.
  }
}

export function readRecoveryDraft(): RecoveryDraft | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = parsed as Partial<RecoveryDraft>;
    if (typeof candidate.contents !== 'string') return null;
    return {
      savedAt: typeof candidate.savedAt === 'string' ? candidate.savedAt : new Date().toISOString(),
      title: typeof candidate.title === 'string' ? candidate.title : 'Черновик',
      contents: candidate.contents,
    };
  } catch {
    return null;
  }
}

export function clearRecoveryDraft(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(RECOVERY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

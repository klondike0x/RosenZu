import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import { EXPORT_BACKGROUND, useThemeStore } from '@/app/theme';
import { useConfirm } from '@/components/confirm/confirm-context';
import { showMessage } from '@/components/message/message-store';
import { toast } from '@/components/toast/toast-store';
import { renderRoadmapImage, type ExportFormat } from '@/features/export/render-image';
import { parseRoadmapFile, serializeRoadmap, suggestFileName } from '@/features/file/parse';
import { getFileService } from '@/features/file/platform';
import { clearRecoveryDraft } from '@/features/file/recovery';
import { useRoadmapStore } from '@/store/roadmapStore';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Неизвестная ошибка.';
}

/** File menu operations: new / open / save / save as / export. */
export function useFileActions() {
  const { getNodes, getNodesBounds } = useReactFlow();
  const confirm = useConfirm();
  const theme = useThemeStore((state) => state.theme);

  const confirmDiscard = useCallback(
    async (action: string): Promise<boolean> => {
      if (!useRoadmapStore.getState().isDirty) return true;
      return confirm({
        title: 'Есть несохранённые изменения',
        description: `${action}: текущая карта будет заменена. Несохранённые правки останутся только в локальном черновике.`,
        confirmLabel: action,
        cancelLabel: 'Отмена',
        destructive: false,
      });
    },
    [confirm],
  );

  const newMap = useCallback(async () => {
    if (!(await confirmDiscard('Создать новую карту'))) return;
    useRoadmapStore.getState().newDocument();
    clearRecoveryDraft();
    toast.success('Создана новая карта', 'Добавьте первый этап на холсте.');
  }, [confirmDiscard]);

  const openMap = useCallback(async () => {
    if (!(await confirmDiscard('Открыть файл'))) return;

    const service = getFileService();
    let opened: Awaited<ReturnType<typeof service.openDocument>>;
    try {
      opened = await service.openDocument();
    } catch (error) {
      showMessage({
        title: 'Не удалось открыть файл',
        description: errorText(error),
      });
      return;
    }
    if (!opened) return;

    const result = parseRoadmapFile(opened.contents);
    if (!result.ok) {
      showMessage({
        title:
          result.error.code === 'unsupported-version'
            ? 'Файл создан в более новой версии RosenZu'
            : 'Файл не открыт',
        description: result.error.message,
        details: result.error.details,
      });
      return;
    }

    useRoadmapStore.getState().loadDocument(result.doc, opened.path);
    clearRecoveryDraft();

    if (result.warnings.length > 0) {
      toast.info('Файл открыт с изменениями', result.warnings.join(' '));
    } else {
      toast.success('Файл открыт', opened.name);
    }
  }, [confirmDiscard]);

  const saveAs = useCallback(async (): Promise<boolean> => {
    const state = useRoadmapStore.getState();
    const service = getFileService();
    try {
      const result = await service.saveDocumentAs(
        suggestFileName(state.doc.title),
        serializeRoadmap(state.doc),
      );
      if (!result) return false;
      state.markSaved(result.path);
      clearRecoveryDraft();
      toast.success('Карта сохранена', result.path ?? 'Файл .rosenzu скачан');
      return true;
    } catch (error) {
      state.markSaveError(errorText(error));
      showMessage({ title: 'Не удалось сохранить карту', description: errorText(error) });
      return false;
    }
  }, []);

  const save = useCallback(async (): Promise<boolean> => {
    const state = useRoadmapStore.getState();
    const service = getFileService();

    if (!state.filePath || service.kind !== 'tauri') {
      return saveAs();
    }

    state.markSaving();
    try {
      await service.writeText(state.filePath, serializeRoadmap(state.doc));
      state.markSaved();
      clearRecoveryDraft();
      toast.success('Сохранено', state.filePath);
      return true;
    } catch (error) {
      state.markSaveError(errorText(error));
      showMessage({ title: 'Не удалось сохранить карту', description: errorText(error) });
      return false;
    }
  }, [saveAs]);

  const exportImage = useCallback(
    async (format: ExportFormat) => {
      const state = useRoadmapStore.getState();
      try {
        const bytes = await renderRoadmapImage(getNodes(), {
          format,
          background: EXPORT_BACKGROUND[theme],
          getBounds: getNodesBounds,
        });
        const base = suggestFileName(state.doc.title).replace(/\.rosenzu$/i, '');
        // The platform layer appends the extension, so the name must not carry it already.
        const path = await getFileService().saveBinary(base || 'roadmap', bytes, format);
        toast.success(
          `Экспорт ${format.toUpperCase()} готов`,
          path ?? 'Файл сохранён через браузер',
        );
      } catch (error) {
        showMessage({ title: 'Не удалось экспортировать карту', description: errorText(error) });
      }
    },
    [getNodes, getNodesBounds, theme],
  );

  return { newMap, openMap, save, saveAs, exportImage, confirmDiscard };
}

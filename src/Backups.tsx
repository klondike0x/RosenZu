import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { DialogTitle, DialogDescription } from './components/ui/dialog';
import { locale, tr } from './i18n';
type Version = { id: number; path: string; stamp: number; title: string };
export function Backups({ restore }: { restore: (id: number) => void }) {
  const [items, set] = useState<Version[]>(),
    [error, warn] = useState('');
  useEffect(() => {
    invoke<Version[]>('list_versions')
      .then(set)
      .catch((e) => warn(String(e)));
  }, []);
  return (
    <>
      <DialogTitle>{tr('Резервные копии')}</DialogTitle>
      <DialogDescription className="pref-hint">
        {locale() === 'ru-RU'
          ? '11 последних снимков и дневные версии за 14 дней. Открываются как отдельный черновик.'
          : '11 recent snapshots and daily versions for 14 days. Opens as a separate draft.'}
      </DialogDescription>
      {error || (items?.length === 0 && tr('Копий пока нет'))}
      <div className="version-list">
        {items?.map((v) => (
          <button key={v.id} title={v.path} onClick={() => restore(v.id)}>
            <strong>{v.title}</strong>
            <time>{new Date(v.stamp * 1000).toLocaleString(locale())}</time>
            <small>{v.path || tr('Локальный черновик')}</small>
          </button>
        ))}
      </div>
    </>
  );
}

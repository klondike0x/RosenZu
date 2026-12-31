import { tr } from '@/i18n';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmContext, type ConfirmOptions } from './confirm-context';

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    pendingRef.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      const entry = { options, resolve };
      pendingRef.current = entry;
      setPending(entry);
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    current?.resolve(value);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) settle(false);
        }}
      >
        {pending ? (
          <DialogContent
            onEscapeKeyDown={() => settle(false)}
            aria-describedby="confirm-description"
          >
            <DialogHeader>
              <DialogTitle className="max-h-32 overflow-auto break-words">
                {pending.options.title}
              </DialogTitle>
              <DialogDescription id="confirm-description">
                {pending.options.description ??
                  tr('Это действие нельзя отменить через кнопку отмены.')}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button autoFocus variant="outline" onClick={() => settle(false)}>
                {pending.options.cancelLabel ?? tr('Отмена')}
              </Button>
              <Button
                variant={pending.options.destructive === false ? 'default' : 'destructive'}
                onClick={() => settle(true)}
              >
                {pending.options.confirmLabel ?? tr('Удалить')}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </ConfirmContext.Provider>
  );
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

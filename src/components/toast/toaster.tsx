import { tr } from '@/i18n';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToastStore, type ToastItem } from './toast-store';

const ICONS = {
  info: Info,
  success: CircleCheck,
  error: CircleAlert,
} as const;

const STYLES = {
  info: 'border-border',
  success: 'border-status-done/40',
  error: 'border-destructive/50',
} as const;

const ICON_STYLES = {
  info: 'text-muted-foreground',
  success: 'text-status-done',
  error: 'text-destructive',
} as const;

function ToastCard({ toast }: { toast: ToastItem }) {
  const dismiss = useToastStore((state) => state.dismiss);
  const Icon = ICONS[toast.variant];

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), 5000);
    return () => window.clearTimeout(timer);
  }, [dismiss, toast.id]);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={cn(
        'pointer-events-auto flex w-80 items-start gap-3 rounded-xl border bg-card p-3 shadow-card',
        STYLES[toast.variant],
      )}
      role="status"
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', ICON_STYLES[toast.variant])} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-5">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {toast.description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(toast.id)}
        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        aria-label={tr('Скрыть уведомление')}
      >
        <X className="size-3.5" />
      </button>
    </motion.li>
  );
}

/** Rendered once at the application root. */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);

  return (
    <ul className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col items-end gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} />
        ))}
      </AnimatePresence>
    </ul>
  );
}

import { motion } from 'framer-motion';
import { Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Shown over an empty canvas: one short explanation and one obvious first action. */
export function EmptyState({ onAddMilestone }: { onAddMilestone(): void }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="pointer-events-auto w-full max-w-md rounded-[14px] border border-border bg-card/95 p-6 text-center shadow-card backdrop-blur"
      >
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="size-6" aria-hidden />
        </div>
        <h2 className="text-lg font-semibold">Нарисуйте первую дорожную карту</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Этап — крупная рамка, задачи — карточки внутри неё. Создайте этап, добавьте задачи и
          выберите прогресс в панели справа.
        </p>
        <Button className="mt-4" onClick={onAddMilestone}>
          <Plus />
          Добавить этап
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          Подсказки по клавишам — <kbd className="rounded border border-border px-1">?</kbd>
        </p>
      </motion.div>
    </div>
  );
}

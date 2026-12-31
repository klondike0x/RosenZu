import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface ProgressLineProps {
  value: number;
  className?: string;
  barClassName?: string;
  /** Accessible label, for example "Прогресс этапа". */
  label?: string;
}

/** Animated progress bar. The numeric value is always shown next to it in the interface. */
export function ProgressLine({ value, className, barClassName, label }: ProgressLineProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={label}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-secondary', className)}
    >
      <motion.div
        className={cn('h-full rounded-full bg-primary', barClassName)}
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
      />
    </div>
  );
}

import { useMemo, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Link2, ListPlus, Plus, Trash2, X } from 'lucide-react';
import { ProgressLine } from '@/components/progress-line';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { averageProgress, computeSubtaskStats, tasksOfMilestone } from '@/features/file/progress';
import {
  subtasksOf,
  type Link,
  type Milestone,
  type MilestoneStatus,
  type Task,
  type TaskPriority,
} from '@/features/file/schema';
import { formatIsoDate } from '@/lib/format';
import { PRIORITY_OPTIONS } from '@/lib/priority';
import { STATUS_META, STATUS_OPTIONS } from '@/lib/status';
import { cn } from '@/lib/utils';
import { useRoadmapStore } from '@/store/roadmapStore';
import { useDeleteActions } from './use-delete-actions';
import { useFieldGesture } from './use-field-gesture';

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Focus/blur grouping turns a whole editing session into a single undo step. */

function MilestoneProperties({ milestone }: { milestone: Milestone }) {
  const doc = useRoadmapStore((state) => state.doc);
  const updateMilestone = useRoadmapStore((state) => state.updateMilestone);
  const addTask = useRoadmapStore((state) => state.addTask);
  const gesture = useFieldGesture();
  const { requestDeleteMilestone } = useDeleteActions();

  const tasks = useMemo(() => tasksOfMilestone(doc, milestone.id), [doc, milestone.id]);
  const progress = averageProgress(tasks.map((task) => task.progress));
  const doneCount = tasks.filter((task) => task.progress >= 100).length;
  const date = formatIsoDate(milestone.date);
  const status = STATUS_META[milestone.status];

  return (
    <>
      <Field label="Название этапа" htmlFor="milestone-title">
        <Input
          id="milestone-title"
          value={milestone.title}
          placeholder="Например, «Запуск MVP»"
          onChange={(event) => updateMilestone(milestone.id, { title: event.target.value })}
          {...gesture}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Дата" htmlFor="milestone-date">
          <Input
            id="milestone-date"
            type="date"
            value={milestone.date ?? ''}
            onChange={(event) =>
              updateMilestone(milestone.id, { date: event.target.value || null })
            }
            onFocus={gesture.onFocus}
            onBlur={gesture.onBlur}
          />
        </Field>

        <Field label="Статус" htmlFor="milestone-status">
          <Select
            value={milestone.status}
            onValueChange={(value) =>
              updateMilestone(milestone.id, { status: value as MilestoneStatus })
            }
          >
            <SelectTrigger id="milestone-status" aria-label="Статус этапа">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  <span className="flex items-center gap-2">
                    <option.icon className={cn('size-3.5', option.textClassName)} aria-hidden />
                    {option.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="rounded-lg border border-border bg-secondary/40 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Прогресс этапа</span>
          <span className="font-semibold tabular-nums">{progress}%</span>
        </div>
        <ProgressLine value={progress} className="mt-2" label="Прогресс этапа" />
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          Считается автоматически по задачам: {doneCount} из {tasks.length} готово.
          {date ? ` Плановая дата — ${date}.` : ''}
        </p>
      </div>

      <Field label="Описание" htmlFor="milestone-description">
        <Textarea
          id="milestone-description"
          value={milestone.description ?? ''}
          placeholder="Коротко о цели этапа"
          onChange={(event) => updateMilestone(milestone.id, { description: event.target.value })}
          onFocus={gesture.onFocus}
          onBlur={gesture.onBlur}
        />
      </Field>

      <div className="space-y-2 border-t border-border pt-3">
        <Button
          variant="secondary"
          className="w-full justify-start"
          onClick={() => addTask(milestone.id)}
        >
          <ListPlus />
          Добавить задачу
        </Button>
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground hover:text-destructive"
          onClick={() => {
            void requestDeleteMilestone(milestone.id);
          }}
        >
          <Trash2 />
          Удалить этап
        </Button>
        <p className="text-[11px] text-muted-foreground">
          Статус «{status.label}»: {status.hint.toLowerCase()}.
        </p>
      </div>
    </>
  );
}

function TaskProperties({ task }: { task: Task }) {
  const doc = useRoadmapStore((state) => state.doc);
  const updateTask = useRoadmapStore((state) => state.updateTask);
  const addSubtask = useRoadmapStore((state) => state.addSubtask);
  const updateSubtask = useRoadmapStore((state) => state.updateSubtask);
  const removeSubtask = useRoadmapStore((state) => state.removeSubtask);
  const setTaskPriority = useRoadmapStore((state) => state.setTaskPriority);
  const beginGesture = useRoadmapStore((state) => state.beginGesture);
  const endGesture = useRoadmapStore((state) => state.endGesture);
  const gesture = useFieldGesture();
  const { requestDeleteTask } = useDeleteActions();

  const milestone = doc.milestones.find((candidate) => candidate.id === task.milestoneId);
  const linkCount = doc.links.filter((link) => link.from === task.id || link.to === task.id).length;
  const subtasks = subtasksOf(task);
  const stats = computeSubtaskStats(subtasks);

  return (
    <>
      {!milestone ? (
        <p className="rounded-lg border border-status-blocked/40 bg-status-blocked/10 p-2 text-[11px] leading-relaxed text-status-blocked">
          Этап этой задачи не найден в файле. Выберите существующий этап ниже.
        </p>
      ) : null}

      <Field label="Название задачи" htmlFor="task-title">
        <Input
          id="task-title"
          value={task.title}
          placeholder="Что нужно сделать"
          onChange={(event) => updateTask(task.id, { title: event.target.value })}
          {...gesture}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Этап" htmlFor="task-milestone">
          <Select
            value={milestone?.id}
            onValueChange={(value) => updateTask(task.id, { milestoneId: value })}
          >
            <SelectTrigger id="task-milestone" aria-label="Этап задачи">
              <SelectValue placeholder="Выберите этап" />
            </SelectTrigger>
            <SelectContent>
              {doc.milestones.map((candidate) => (
                <SelectItem key={candidate.id} value={candidate.id}>
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        STATUS_META[candidate.status].dotClassName,
                      )}
                      aria-hidden
                    />
                    {candidate.title || 'Без названия'}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Приоритет" htmlFor="task-priority">
          <Select
            value={task.priority ?? 'none'}
            onValueChange={(value) =>
              setTaskPriority(task.id, value === 'none' ? null : (value as TaskPriority))
            }
          >
            <SelectTrigger id="task-priority" aria-label="Приоритет задачи">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Без приоритета</SelectItem>
              {PRIORITY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  <span className="flex items-center gap-2">
                    <option.icon className={cn('size-3.5', option.textClassName)} aria-hidden />
                    {option.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {stats.total > 0 ? (
        <Field
          label="Прогресс"
          hint="Считается по подзадачам: отметьте пункты чеклиста, и прогресс задачи, этапа и карты обновится."
        >
          <div className="rounded-lg border border-border bg-secondary/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {stats.done} из {stats.total}
              </span>
              <span className="font-semibold tabular-nums">{task.progress}%</span>
            </div>
            <ProgressLine value={task.progress} className="mt-2" label="Прогресс задачи" />
          </div>
        </Field>
      ) : (
        <Field
          label="Прогресс"
          htmlFor="task-progress"
          hint="0 — задача не начата, 100 — выполнена. Прогресс этапа считается по этому значению."
        >
          <div className="flex items-center gap-3">
            <Slider
              value={[task.progress]}
              min={0}
              max={100}
              step={5}
              aria-label="Прогресс задачи"
              onValueChange={([value]) => updateTask(task.id, { progress: value })}
              onPointerDown={() => beginGesture()}
              onPointerUp={() => endGesture()}
              onKeyDown={() => beginGesture()}
              onKeyUp={() => endGesture()}
              className="flex-1"
            />
            <Input
              id="task-progress"
              type="number"
              min={0}
              max={100}
              step={1}
              value={task.progress}
              onChange={(event) => updateTask(task.id, { progress: Number(event.target.value) })}
              onFocus={gesture.onFocus}
              onBlur={gesture.onBlur}
              className="w-20 text-right tabular-nums"
            />
          </div>
        </Field>
      )}

      <Field
        label="Подзадачи"
        hint={
          stats.total > 0
            ? `Выполнено ${stats.done} из ${stats.total}. Прогресс задачи считается по чеклисту.`
            : 'Чеклист виден прямо в карточке задачи на холсте.'
        }
      >
        <div className="space-y-1.5">
          {subtasks.length > 0 ? (
            <ul className="space-y-1">
              {subtasks.map((subtask, index) => (
                <li key={subtask.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={subtask.done}
                    aria-label={`Подзадача «${subtask.title}»`}
                    onClick={() => updateSubtask(task.id, subtask.id, { done: !subtask.done })}
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                      subtask.done
                        ? 'border-status-done bg-status-done text-background'
                        : 'border-muted-foreground/40 text-transparent hover:border-status-done/70',
                    )}
                  >
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </button>
                  <Input
                    value={subtask.title}
                    aria-label={`Название подзадачи ${index + 1}`}
                    onChange={(event) =>
                      updateSubtask(task.id, subtask.id, { title: event.target.value })
                    }
                    onFocus={gesture.onFocus}
                    onBlur={gesture.onBlur}
                    className="h-8 text-xs"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeSubtask(task.id, subtask.id)}
                    aria-label={`Удалить подзадачу ${index + 1}`}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            className="w-full justify-start"
            onClick={() => addSubtask(task.id, 'Новая подзадача')}
          >
            <Plus />
            Добавить подзадачу
          </Button>
        </div>
      </Field>

      <Field label="Заметки" htmlFor="task-notes">
        <Textarea
          id="task-notes"
          value={task.notes ?? ''}
          placeholder="Детали, ссылки, договорённости"
          onChange={(event) => updateTask(task.id, { notes: event.target.value })}
          onFocus={gesture.onFocus}
          onBlur={gesture.onBlur}
        />
      </Field>

      <dl className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-[11px]">
        <div>
          <dt className="text-muted-foreground">Позиция</dt>
          <dd className="font-mono tabular-nums">
            {task.x} : {task.y}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Связи</dt>
          <dd className="flex items-center gap-1 tabular-nums">
            <Link2 className="size-3" aria-hidden />
            {linkCount}
          </dd>
        </div>
      </dl>

      <div className="space-y-2 border-t border-border pt-3">
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground hover:text-destructive"
          onClick={() => {
            void requestDeleteTask(task.id);
          }}
        >
          <Trash2 />
          Удалить задачу
        </Button>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Связь между задачами создаётся перетаскиванием от правой точки карточки к левой точке
          другой карточки.
        </p>
      </div>
    </>
  );
}

function LinkProperties({ link }: { link: Link }) {
  const doc = useRoadmapStore((state) => state.doc);
  const { requestDeleteLink } = useDeleteActions();

  const from = doc.tasks.find((task) => task.id === link.from);
  const to = doc.tasks.find((task) => task.id === link.to);

  return (
    <>
      <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Связь</p>
        <div className="mt-2 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">
            {from?.title || 'Задача удалена'}
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 truncate font-medium">
            {to?.title || 'Задача удалена'}
          </span>
        </div>
      </div>

      <Button
        variant="ghost"
        className="w-full justify-start text-muted-foreground hover:text-destructive"
        onClick={() => requestDeleteLink(link.id)}
      >
        <Trash2 />
        Удалить связь
      </Button>
    </>
  );
}

/**
 * Right-hand properties panel. It is an overlay drawer on narrow screens and a fixed column
 * on wide ones, and appears only while something is selected.
 */
export function PropertiesPanel() {
  const doc = useRoadmapStore((state) => state.doc);
  const selection = useRoadmapStore((state) => state.selection);
  const setSelection = useRoadmapStore((state) => state.setSelection);

  const milestone =
    selection?.kind === 'milestone'
      ? doc.milestones.find((candidate) => candidate.id === selection.id)
      : undefined;
  const task =
    selection?.kind === 'task'
      ? doc.tasks.find((candidate) => candidate.id === selection.id)
      : undefined;
  const link =
    selection?.kind === 'link'
      ? doc.links.find((candidate) => candidate.id === selection.id)
      : undefined;

  const heading = milestone ? 'Этап' : task ? 'Задача' : link ? 'Связь' : null;
  const visible = Boolean(heading);

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.aside
          key="properties-panel"
          aria-label="Панель свойств"
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 18 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="absolute inset-y-0 right-0 z-40 flex w-80 max-w-[92vw] flex-col border-l border-border bg-card shadow-2xl lg:static lg:z-0 lg:w-[336px] lg:max-w-none lg:shadow-none"
        >
          <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Свойства</p>
              <h2 className="truncate text-sm font-semibold">{heading}</h2>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setSelection(null)}
              aria-label="Закрыть панель свойств"
            >
              <X />
            </Button>
          </header>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
            {milestone ? <MilestoneProperties milestone={milestone} /> : null}
            {task ? <TaskProperties task={task} /> : null}
            {link ? <LinkProperties link={link} /> : null}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}

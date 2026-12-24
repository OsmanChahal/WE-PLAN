import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFeedback } from '../../components/feedback';
import { Sheet } from '../../components/Sheet';
import { Button, ChoiceGroup, cx, Field, inputStyle, Switch } from '../../components/ui';
import {
  applyChange,
  taskColors,
  useCreateTask,
  useDeleteTask,
  useUpdateTask,
  type Task,
  type TaskInput,
} from '../../data/tasks';
import { useSessionForTask } from '../../data/workouts';
import type { IsoDate } from '../../lib/dates';
import { colorStyles } from './colors';

const emojis = ['📚', '💼', '🛒', '🏠', '🎨', '🙌', '🏀', '🕌', '💊', '✈️'];
const reminders = [null, 0, 10, 30, 60, 1440] as const;

export function TaskEditor({
  task,
  date,
  onClose,
}: {
  task: Task | null;
  date: IsoDate;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { toast, showError, confirm } = useFeedback();
  const create = useCreateTask();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const workout = useSessionForTask(task?.kind === 'workout' ? task.id : null);

  const [form, setForm] = useState<TaskInput>(() => ({
    title: task?.title ?? '',
    description: task?.description ?? '',
    emoji: task?.emoji ?? null,
    color: task?.color ?? 'blue',
    due_date: task?.due_date ?? date,
    due_time: task?.due_time?.slice(0, 5) ?? null,
    remind_before: task?.remind_before ?? null,
    is_private: task?.is_private ?? false,
  }));
  const [state, setState] = useState({
    status: task?.status ?? 'todo',
    progress: task?.progress ?? 0,
  });
  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const change = (next: Partial<typeof state>) => {
    if (!task) return;
    const { status, progress } = applyChange({ ...task, ...state }, next);
    setState({ status, progress });
  };

  const busy = create.isPending || update.isPending || remove.isPending;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const input = {
      ...form,
      title: form.title.trim(),
      remind_before: form.due_time ? form.remind_before : null,
    };
    try {
      if (task) {
        // Sent only when changed, so the database keeps the two in agreement.
        const progress =
          state.progress !== task.progress
            ? { progress: state.progress }
            : state.status !== task.status
              ? { status: state.status }
              : {};
        await update.mutateAsync({ id: task.id, change: { ...input, ...progress } });
        toast(t('tasks.saved'));
      } else {
        await create.mutateAsync(input);
        toast(t('tasks.added'));
      }
      onClose();
    } catch (error) {
      showError(error);
    }
  };

  const askDelete = async () => {
    if (!task) return;
    const yes = await confirm({
      title: t('tasks.deleteTitle'),
      body: t('tasks.deleteBody', { title: task.title }),
      action: t('common.delete'),
    });
    if (!yes) return;
    try {
      await remove.mutateAsync(task.id);
      toast(t('tasks.deleted'));
      onClose();
    } catch (error) {
      showError(error);
    }
  };

  return (
    <Sheet title={t(task ? 'tasks.edit' : 'tasks.add')} onClose={onClose}>
      <form onSubmit={(event) => void save(event)} className="grid gap-5">
        {workout && (
          <Link
            to={`/workout/session/${workout}`}
            onClick={onClose}
            className="flex min-h-12 items-center justify-center rounded-2xl bg-green-soft px-5 py-3 font-semibold text-green-ink"
          >
            {t('workout.open')}
          </Link>
        )}
        <Field label={t('tasks.title')}>
          {(ids) => (
            <input
              {...ids}
              required
              maxLength={120}
              pattern=".*\S.*"
              title={t('tasks.titleNeeded')}
              value={form.title}
              onChange={(event) => set('title', event.target.value)}
              placeholder={t('tasks.titleExample')}
              className={inputStyle}
              enterKeyHint="done"
            />
          )}
        </Field>
        {task && (
          <div className="grid gap-3">
            <ChoiceGroup
              legend={t('tasks.statusLabel')}
              className="grid grid-cols-3"
              value={state.status}
              onChange={(status) => change({ status })}
              choices={(['todo', 'progress', 'done'] as const).map((value) => ({
                value,
                label: t(`tasks.status.${value}`),
              }))}
            />
            <Field label={`${t('tasks.progress')} · \u2066${state.progress}%\u2069`}>
              {(ids) => (
                <input
                  {...ids}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={state.progress}
                  onChange={(event) => change({ progress: Number(event.target.value) })}
                  className="h-11 w-full accent-brand"
                />
              )}
            </Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('tasks.date')}>
            {(ids) => (
              <input
                {...ids}
                type="date"
                required
                value={form.due_date}
                onChange={(event) => set('due_date', event.target.value)}
                className={cx(inputStyle, 'min-w-0 px-3')}
              />
            )}
          </Field>
          <Field label={t('tasks.time')}>
            {(ids) => (
              <input
                {...ids}
                type="time"
                value={form.due_time ?? ''}
                onChange={(event) => set('due_time', event.target.value || null)}
                className={cx(inputStyle, 'min-w-0 px-3')}
              />
            )}
          </Field>
        </div>
        <Field
          label={t('tasks.reminder')}
          hint={form.due_time ? undefined : t('tasks.reminderNeedsTime')}
        >
          {(ids) => (
            <select
              {...ids}
              disabled={!form.due_time}
              value={form.due_time ? String(form.remind_before) : 'null'}
              onChange={(event) =>
                set(
                  'remind_before',
                  event.target.value === 'null' ? null : Number(event.target.value),
                )
              }
              className={cx(inputStyle, 'disabled:opacity-60')}
            >
              {[
                ...reminders,
                ...(form.remind_before === null ||
                (reminders as readonly (number | null)[]).includes(form.remind_before)
                  ? []
                  : [form.remind_before]),
              ].map((minutes) => (
                <option key={String(minutes)} value={String(minutes)}>
                  {minutes === null
                    ? t('tasks.remind.none')
                    : minutes === 0
                      ? t('tasks.remind.atTime')
                      : minutes === 60
                        ? t('tasks.remind.hour')
                        : minutes === 1440
                          ? t('tasks.remind.day')
                          : t('tasks.remind.minutes', { count: minutes })}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t('tasks.notes')}>
          {(ids) => (
            <textarea
              {...ids}
              rows={2}
              maxLength={1000}
              value={form.description}
              onChange={(event) => set('description', event.target.value)}
              className={inputStyle}
            />
          )}
        </Field>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{t('tasks.color')}</legend>
          <div className="flex gap-2">
            {taskColors.map((color) => (
              <label
                key={color}
                className="grid size-12 place-items-center rounded-full border-2 border-transparent has-checked:border-ink has-focus-visible:outline-3 has-focus-visible:outline-brand-ink"
              >
                <input
                  type="radio"
                  name="color"
                  className="sr-only"
                  aria-label={t(`tasks.colors.${color}`)}
                  checked={form.color === color}
                  onChange={() => set('color', color)}
                />
                <span className={cx('size-9 rounded-full', colorStyles[color].dot)} />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{t('tasks.emoji')}</legend>
          <div className="-mx-6 no-scrollbar flex gap-1 overflow-x-auto px-6 py-1">
            {[
              null,
              ...(form.emoji && !emojis.includes(form.emoji) ? [form.emoji] : []),
              ...emojis,
            ].map((emoji) => (
              <label
                key={emoji ?? 'none'}
                className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-transparent text-2xl has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-brand-ink"
              >
                <input
                  type="radio"
                  name="emoji"
                  className="sr-only"
                  aria-label={emoji ?? t('tasks.noEmoji')}
                  checked={form.emoji === emoji}
                  onChange={() => set('emoji', emoji)}
                />
                <span aria-hidden="true" className={emoji ? '' : 'text-base text-muted'}>
                  {emoji ?? '—'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Switch
          label={t('tasks.privateSwitch')}
          hint={t('tasks.privateHint')}
          checked={form.is_private}
          onChange={(value) => set('is_private', value)}
        />
        <div className="flex gap-3">
          {task && (
            <Button
              look="danger"
              aria-label={t('common.delete')}
              disabled={busy}
              onClick={() => void askDelete()}
            >
              <Trash2 className="size-5" aria-hidden="true" />
            </Button>
          )}
          <Button type="submit" busy={busy} className="flex-1">
            {t(task ? 'common.save' : 'tasks.add')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

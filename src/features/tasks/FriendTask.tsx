import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from '../../components/feedback';
import { Sheet } from '../../components/Sheet';
import { cx, ProgressBar } from '../../components/ui';
import { useUserId } from '../../data/session';
import { reactionEmojis, useReact, useTasks, type Task } from '../../data/tasks';
import { useLanguage } from '../../i18n';
import { formatDate, formatTime } from '../../lib/dates';

/** A friend's task: everything can be read, nothing changed, and you can react. */
export function FriendTask({
  task: opened,
  onClose,
}: {
  task: Task;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const userId = useUserId();
  const { showError } = useFeedback();
  // Follows changes while the panel is open, and closes when the task is gone.
  const { data } = useTasks(opened.owner_id, opened.due_date);
  const live = data?.find((task) => task.id === opened.id);
  const gone = data !== undefined && !live;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  const task = live ?? opened;
  const react = useReact();
  const saved = task.reactions.find((reaction) => reaction.user_id === userId)?.emoji;
  const mine = react.isPending ? (react.variables.emoji ?? undefined) : saved;

  return (
    <Sheet title={`${task.title} ${task.emoji ?? ''}`.trim()} onClose={onClose}>
      <div className="grid gap-5">
        <p className="text-muted">
          {formatDate(task.due_date, language)}
          {task.due_time && ` · ${formatTime(task.due_time, language)}`}
        </p>
        {task.description && (
          <p className="break-words whitespace-pre-wrap">{task.description}</p>
        )}
        <div className="grid gap-2">
          <div className="flex justify-between font-semibold">
            <span>{t(`tasks.status.${task.status}`)}</span>
            <span dir="ltr">{task.progress}%</span>
          </div>
          <ProgressBar value={task.progress} label={t('tasks.progress')} />
        </div>
        <div>
          <h3 className="mb-2 font-semibold">{t('tasks.react')}</h3>
          <div className="flex justify-between gap-2">
            {reactionEmojis.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={mine === emoji}
                aria-label={emoji}
                onClick={() =>
                  react.mutate(
                    { taskId: task.id, emoji: mine === emoji ? null : emoji },
                    { onError: showError },
                  )
                }
                className={cx(
                  'grid size-14 place-items-center rounded-2xl border-2 text-2xl transition active:scale-90',
                  mine === emoji ? 'border-brand bg-brand-soft' : 'border-line bg-soft',
                )}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

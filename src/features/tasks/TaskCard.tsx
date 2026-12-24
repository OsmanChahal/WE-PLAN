import { Lock, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Pattern } from '../../components/Pattern';
import { cx, ProgressBar } from '../../components/ui';
import type { Task } from '../../data/tasks';
import { useLanguage } from '../../i18n';
import { formatDate, formatTime } from '../../lib/dates';
import { colorStyles } from './colors';

/** The solid card in the "Today's Tasks" row. */
export function TaskTile({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        'relative flex min-h-56 w-60 shrink-0 snap-start flex-col overflow-hidden rounded-[1.75rem] p-5 text-start shadow-card transition active:scale-[0.98]',
        colorStyles[task.color].solid,
      )}
    >
      <Pattern className="opacity-8" />
      <span className="relative flex w-full items-start gap-2 text-lg font-bold">
        <span className="line-clamp-2 min-w-0 break-words">{task.title}</span>
        {task.emoji && <span aria-hidden="true">{task.emoji}</span>}
        {task.is_private && (
          <Lock
            className="ms-auto mt-1 size-4 shrink-0"
            role="img"
            aria-label={t('tasks.private')}
          />
        )}
      </span>
      {task.description && (
        <span className="relative mt-2 line-clamp-2 break-words">{task.description}</span>
      )}
      <span className="relative mt-2">
        {task.due_time ? formatTime(task.due_time, language) : t('tasks.anyTime')}
        {task.series_id && (
          <Repeat
            className="ms-2 inline size-4"
            role="img"
            aria-label={t('repeat.repeats')}
          />
        )}
      </span>
      <span className="relative mt-auto grid w-full gap-2 pt-4">
        <span className="flex justify-between font-semibold">
          <span>{t('tasks.progress')}</span>
          <span dir="ltr">{task.progress}%</span>
        </span>
        <ProgressBar value={task.progress} label={t('tasks.progress')} onCard />
      </span>
    </button>
  );
}

/** The wide card used in the day view and in search results. */
export function TaskRow({
  task,
  highlight = false,
  showDate = false,
  onOpen,
}: {
  task: Task;
  highlight?: boolean;
  showDate?: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const color = colorStyles[task.color];
  const done = task.status === 'done';
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        'relative w-full min-w-0 overflow-hidden rounded-[1.75rem] p-5 text-start transition active:scale-[0.99]',
        highlight ? cx(color.solid, 'shadow-card') : color.soft,
      )}
    >
      <Pattern className={highlight ? 'opacity-8' : color.pattern} />
      <span className="relative flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-lg font-bold break-words">
          <span className={done ? 'line-through decoration-2 opacity-80' : ''}>
            {task.title}
          </span>{' '}
          {task.emoji && <span aria-hidden="true">{task.emoji}</span>}
          {task.is_private && (
            <Lock
              className="ms-1 inline size-4"
              role="img"
              aria-label={t('tasks.private')}
            />
          )}
        </span>
        <span className="shrink-0 text-sm">
          {task.due_time ? formatTime(task.due_time, language) : t('tasks.anyTime')}
        </span>
      </span>
      {task.description && (
        <span
          className={cx(
            'relative mt-1 line-clamp-2 break-words',
            !highlight && 'text-muted',
          )}
        >
          {task.description}
        </span>
      )}
      <span className="relative mt-3 flex flex-wrap items-center gap-2 text-sm font-medium">
        <span className={highlight ? '' : color.ink}>
          {t(`tasks.status.${task.status}`)}{' '}
          {task.status === 'progress' && <bdi dir="ltr">{task.progress}%</bdi>}
        </span>
        {task.series_id && (
          <Repeat
            className={cx('size-4', !highlight && color.ink)}
            role="img"
            aria-label={t('repeat.repeats')}
          />
        )}
        {showDate && (
          <span className={highlight ? '' : 'text-muted'}>
            · {formatDate(task.due_date, language, { day: 'numeric', month: 'short' })}
          </span>
        )}
        {task.reactions.length > 0 && (
          <span
            className="ms-auto flex gap-1 rounded-full bg-raised px-2 py-0.5 text-ink"
            aria-label={t('tasks.reactions', { count: task.reactions.length })}
            role="img"
          >
            {task.reactions.slice(0, 4).map((reaction) => (
              <span key={reaction.user_id}>{reaction.emoji}</span>
            ))}
          </span>
        )}
      </span>
    </button>
  );
}

import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Empty, Loaded, useFeedback } from '../../components/feedback';
import { BackButton, Screen } from '../../components/layout';
import { Avatar, Button, cx, IconButton } from '../../components/ui';
import { useMe } from '../../data/profile';
import { useFriends } from '../../data/rooms';
import { useUserId } from '../../data/session';
import { useTasks, useUpdateTask, type Task } from '../../data/tasks';
import { useToday } from '../../data/useToday';
import { useLanguage } from '../../i18n';
import {
  addDays,
  firstWeekday,
  formatDate,
  formatWeekday,
  isIsoDate,
  localTime,
  weekday,
  weekOf,
} from '../../lib/dates';
import { TaskRow } from '../tasks/TaskCard';
import { useTaskSheets } from '../tasks/TaskSheets';

export function DayPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const today = useToday();
  const userId = useUserId();
  const me = useMe();
  const friends = useFriends();
  const navigate = useNavigate();
  const { add } = useTaskSheets();
  const params = useParams();
  const [search, setSearch] = useSearchParams();

  const date = isIsoDate(params.date) ? params.date : today;
  const friend = friends.find((person) => person.id === search.get('person'));
  const ownerId = friend?.id ?? userId;
  const query = useTasks(ownerId, date);

  const goTo = (next: string) =>
    void navigate(
      { pathname: `/day/${next}`, search: search.toString() },
      { replace: true },
    );
  const people = [
    ...(me.data ? [{ ...me.data.profile, label: t('common.you'), person: '' }] : []),
    ...friends.map((person) => ({
      ...person,
      label: person.display_name,
      person: person.id,
    })),
  ];

  return (
    <Screen>
      <header className="mb-5 flex items-center justify-between">
        <BackButton to="/" />
        <Button onClick={() => add(date)}>
          <Plus className="size-6" aria-hidden="true" />
          {t('tasks.add')}
        </Button>
      </header>

      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-xl font-bold">
          {date === today ? t('day.today') : formatDate(date, language)}
        </h1>
        <div className="flex gap-1">
          <IconButton
            label={t('day.previousWeek')}
            onClick={() => goTo(addDays(date, -7))}
          >
            <ChevronLeft className="size-5 rtl:-scale-x-100" aria-hidden="true" />
          </IconButton>
          <IconButton label={t('day.nextWeek')} onClick={() => goTo(addDays(date, 7))}>
            <ChevronRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <nav aria-label={t('day.week')} className="mb-5 grid grid-cols-7">
        {weekOf(date, firstWeekday[language]).map((day) => (
          <button
            key={day}
            type="button"
            aria-current={day === date ? 'date' : undefined}
            onClick={() => goTo(day)}
            className={cx(
              'relative grid min-h-16 content-center justify-items-center gap-1 rounded-2xl',
              day === date ? 'font-bold text-brand-ink' : 'font-medium text-muted',
            )}
          >
            <span className="sr-only">{formatDate(day, language)}</span>
            <span aria-hidden="true" className="text-xs">
              {formatWeekday(weekday(day), language)}
            </span>
            <span
              aria-hidden="true"
              className={day === today ? 'underline underline-offset-4' : ''}
            >
              {Number(day.slice(8))}
            </span>
            {day === date && (
              <span
                aria-hidden="true"
                className="absolute bottom-0.5 size-1.5 rounded-full bg-brand-ink"
              />
            )}
          </button>
        ))}
      </nav>

      {friends.length > 0 && (
        <div
          role="group"
          aria-label={t('day.whose')}
          className="-mx-6 mb-6 no-scrollbar flex gap-2 overflow-x-auto px-6 py-1"
        >
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              aria-pressed={person.id === ownerId}
              onClick={() =>
                setSearch(person.person ? { person: person.person } : {}, {
                  replace: true,
                })
              }
              className="flex min-h-12 shrink-0 items-center gap-2 rounded-full border-2 border-line py-1 ps-1 pe-4 font-medium aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand-ink"
            >
              <Avatar
                name={person.display_name}
                url={person.avatar_url}
                className="size-9 rounded-full"
              />
              {person.label}
            </button>
          ))}
        </div>
      )}

      <Loaded query={query}>
        {(tasks) =>
          tasks.length > 0 ? (
            <Timeline tasks={tasks} isToday={date === today} />
          ) : friend ? (
            <Empty art="🌤️" title={t('day.friendEmpty', { name: friend.display_name })} />
          ) : (
            <Empty art="🌤️" title={t('day.empty')} body={t('day.emptyBody')}>
              <Button look="soft" onClick={() => add(date)}>
                {t('tasks.add')}
              </Button>
            </Empty>
          )
        }
      </Loaded>
    </Screen>
  );
}

/** The task to do now: the last one that has started, else the next one. */
export function currentTask(tasks: Task[], now: string): string | undefined {
  const open = tasks.filter((task) => task.status !== 'done');
  const started = open.filter(
    (task) => task.due_time && task.due_time.slice(0, 5) <= now,
  );
  return (started.at(-1) ?? open.find((task) => task.due_time) ?? open[0])?.id;
}

function Timeline({ tasks, isToday }: { tasks: Task[]; isToday: boolean }) {
  const { t } = useTranslation();
  const userId = useUserId();
  const { open } = useTaskSheets();
  const update = useUpdateTask();
  const { showError } = useFeedback();
  const current = isToday ? currentTask(tasks, localTime()) : undefined;

  return (
    <ol className="-ms-3">
      {tasks.map((task, index) => {
        const done = task.status === 'done';
        const mark = (
          <span
            className={cx(
              'grid size-6 place-items-center rounded-full border-3 border-card-red transition',
              done && 'bg-card-red text-white',
              !done && task.id === current && 'ring-4 ring-red-soft',
            )}
          >
            {done && <Check className="size-4" strokeWidth={3.5} aria-hidden="true" />}
            {!done && task.id === current && (
              <span className="size-2.5 rounded-full bg-card-red" />
            )}
          </span>
        );
        return (
          <li key={task.id} className="relative flex gap-1 pb-4">
            {index < tasks.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute start-[1.4375rem] top-11 -bottom-3 w-0.5 rounded-full bg-card-red"
              />
            )}
            {task.owner_id === userId ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={t('tasks.markDone', { title: task.title })}
                onClick={() =>
                  update.mutate(
                    { id: task.id, change: { status: done ? 'todo' : 'done' } },
                    { onError: showError },
                  )
                }
                className="grid size-12 shrink-0 place-items-center rounded-full"
              >
                {mark}
              </button>
            ) : (
              <span
                role="img"
                aria-label={t(`tasks.status.${task.status}`)}
                className="grid size-12 shrink-0 place-items-center"
              >
                {mark}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <TaskRow
                task={task}
                highlight={task.id === current}
                onOpen={() => open(task)}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

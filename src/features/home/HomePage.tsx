import {
  CircleCheckBig,
  ClipboardList,
  Dumbbell,
  LoaderCircle,
  Settings,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Empty, Loaded } from '../../components/feedback';
import { Screen } from '../../components/layout';
import { Avatar, Button, cx, ProgressBar } from '../../components/ui';
import { useMe, type Profile } from '../../data/profile';
import { useFriends, useRooms } from '../../data/rooms';
import { useUserId } from '../../data/session';
import { hasCome, useTasks, type TaskStatus } from '../../data/tasks';
import { useToday } from '../../data/useToday';
import { monthOf, type IsoDate } from '../../lib/dates';
import { PhoneSetupCard } from '../settings/PhoneSetup';
import { TaskTile } from '../tasks/TaskCard';
import { SearchBox } from '../tasks/TaskListPage';
import { useTaskSheets } from '../tasks/TaskSheets';

const statusCards = [
  {
    status: 'todo',
    icon: ClipboardList,
    style: 'border-red-ink bg-red-soft text-red-ink',
  },
  {
    status: 'progress',
    icon: LoaderCircle,
    style: 'border-yellow-ink bg-yellow-soft text-yellow-ink',
  },
  {
    status: 'done',
    icon: CircleCheckBig,
    style: 'border-green-ink bg-green-soft text-green-ink',
  },
] as const;

export function greetingKey(hour: number) {
  if (hour >= 5 && hour < 12) return 'home.morning';
  if (hour >= 12 && hour < 17) return 'home.afternoon';
  return 'home.evening';
}

export function HomePage() {
  const { t } = useTranslation();
  const me = useMe();
  const userId = useUserId();
  const today = useToday();
  const navigate = useNavigate();
  const { add, open } = useTaskSheets();
  const [search, setSearch] = useState('');
  const { from, to } = monthOf(today);
  const month = useTasks(userId, from, to);

  const counted = month.data?.filter((task) => hasCome(task, today));
  const name = me.data?.profile.display_name ?? '';
  const count = (status: TaskStatus) =>
    counted?.filter((task) => task.status === status).length;

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    void navigate(`/tasks?${new URLSearchParams({ q: search }).toString()}`);
  };

  return (
    <Screen>
      <header className="mb-7 flex items-center justify-between">
        <Link
          to="/settings"
          aria-label={t('settings.title')}
          className="grid size-12 place-items-center rounded-full bg-soft"
        >
          <Settings className="size-6" aria-hidden="true" />
        </Link>
        {me.data && (
          <Avatar
            name={name}
            url={me.data.profile.avatar_url}
            className="size-13 shadow-[0_10px_30px_-4px_rgb(255_201_60/0.55)]"
          />
        )}
      </header>

      <p className="text-lg text-muted">
        {t(greetingKey(new Date().getHours()), { name: name.split(' ')[0] })}
      </p>
      <h1 className="mt-1 mb-7 text-3xl leading-snug font-bold text-balance">
        <Trans
          i18nKey="home.month"
          count={counted?.length ?? 0}
          components={{ mark: <span className="text-brand-ink" /> }}
        />{' '}
        <span aria-hidden="true">👍</span>
      </h1>

      <PhoneSetupCard />

      <form role="search" onSubmit={submitSearch} className="mb-6">
        <SearchBox value={search} onChange={setSearch} />
      </form>

      <nav aria-label={t('tasks.statusLabel')} className="mb-9 grid grid-cols-3 gap-3">
        {statusCards.map(({ status, icon: Icon, style }) => (
          <Link
            key={status}
            to={`/tasks?status=${status}`}
            className="grid justify-items-center gap-2.5 rounded-[3rem] bg-soft px-2 pt-6 pb-5 text-center font-medium transition active:scale-95"
          >
            <span
              className={cx('grid size-16 place-items-center rounded-full border', style)}
            >
              <Icon className="size-7" aria-hidden="true" />
            </span>
            <span>
              {t(`tasks.status.${status}`)}
              <span className="block text-sm text-muted">{count(status) ?? '–'}</span>
            </span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="today" className="mb-9">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="today" className="text-2xl font-bold">
            {t('home.today')}
          </h2>
          <Link to="/day" className="flex min-h-12 items-center px-2 text-muted">
            {t('home.seeAll')}
          </Link>
        </div>
        <Loaded query={month} rows={2}>
          {(tasks) => {
            const todays = tasks
              .filter((task) => task.due_date === today)
              // Finished tasks move to the end.
              .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'));
            if (todays.length === 0) {
              return (
                <Empty art="✨" title={t('home.empty')} body={t('home.emptyBody')}>
                  <Button look="soft" onClick={() => add(today)}>
                    {t('tasks.add')}
                  </Button>
                </Empty>
              );
            }
            return (
              <ul className="-mx-6 no-scrollbar flex snap-x scroll-px-6 gap-4 overflow-x-auto px-6 pb-6">
                {todays.map((task) => (
                  <li key={task.id} className="flex">
                    <TaskTile task={task} onOpen={() => open(task)} />
                  </li>
                ))}
              </ul>
            );
          }}
        </Loaded>
      </section>

      <Friends today={today} />
    </Screen>
  );
}

function Friends({ today }: { today: IsoDate }) {
  const { t } = useTranslation();
  const rooms = useRooms();
  const friends = useFriends();
  return (
    <section aria-labelledby="friends">
      <h2 id="friends" className="mb-4 text-2xl font-bold">
        {t('home.friends')}
      </h2>
      <Loaded query={rooms} rows={1}>
        {(list) =>
          friends.length === 0 ? (
            <Empty art="🤝" title={t('home.noFriends')} body={t('home.noFriendsBody')}>
              <Link
                to={list[0] ? `/rooms/${list[0].id}` : '/rooms'}
                className="inline-flex min-h-12 items-center rounded-2xl bg-brand-soft px-5 font-semibold text-brand-ink"
              >
                {t(list[0] ? 'rooms.invite' : 'home.startRoom')}
              </Link>
            </Empty>
          ) : (
            <ul className="grid gap-3">
              {friends.map((friend) => (
                <li key={friend.id}>
                  <FriendCard friend={friend} today={today} />
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </section>
  );
}

function FriendCard({ friend, today }: { friend: Profile; today: IsoDate }) {
  const { t } = useTranslation();
  const { data: tasks } = useTasks(friend.id, today);
  const done = tasks?.filter((task) => task.status === 'done').length ?? 0;
  const total = tasks?.length ?? 0;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const workout = tasks?.some(
    (task) => task.kind === 'workout' && task.status === 'done',
  );
  return (
    <Link
      to={`/day/${today}?person=${friend.id}`}
      className="flex items-center gap-4 rounded-3xl bg-soft p-4 transition active:scale-[0.99]"
    >
      <Avatar name={friend.display_name} url={friend.avatar_url} />
      <span className="grid min-w-0 flex-1 gap-1.5">
        <span className="flex items-center justify-between gap-2 font-semibold">
          <span className="truncate">{friend.display_name}</span>
          {workout && (
            <Dumbbell
              className="size-5 shrink-0 text-green-ink"
              role="img"
              aria-label={t('home.workoutDone')}
            />
          )}
        </span>
        <span className="text-sm text-muted">
          {total ? t('rooms.doneOf', { done, total }) : t('rooms.noTasks')}
        </span>
        <ProgressBar
          value={percent}
          label={t('home.friendProgress', { name: friend.display_name })}
        />
      </span>
    </Link>
  );
}

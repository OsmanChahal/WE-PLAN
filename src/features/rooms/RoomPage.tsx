import { Copy, Dumbbell, RefreshCw, Settings2, Share2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { Empty, Loaded, useFeedback } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import { Avatar, Button, ChoiceGroup, ProgressBar } from '../../components/ui';
import {
  useDeleteRoom,
  useLeaveRoom,
  useResetInviteCode,
  useRooms,
  useRoomSummary,
  useUpdateRoom,
  type Room,
} from '../../data/rooms';
import { useUserId } from '../../data/session';
import { useToday } from '../../data/useToday';
import { useLanguage } from '../../i18n';
import { addDays, formatTime, formatWeekday } from '../../lib/dates';
import { inviteLink, showCode } from '../../lib/invite';
import { copyText, shareText } from '../../lib/platform';
import { RoomForm } from './RoomForm';

/** Finds the room in the address, or says that it is gone. */
function WithRoom({ children }: { children: (room: Room) => React.ReactNode }) {
  const { t } = useTranslation();
  const { roomId } = useParams();
  const query = useRooms();
  return (
    <Loaded query={query}>
      {(rooms) => {
        const room = rooms.find((candidate) => candidate.id === roomId);
        if (room) return children(room);
        return (
          <>
            <PageHeader title={t('rooms.title')} />
            <Empty art="🚪" title={t('rooms.gone')} />
          </>
        );
      }}
    </Loaded>
  );
}

export function RoomPage() {
  return (
    <Screen>
      <WithRoom>{(room) => <RoomDetails key={room.id} room={room} />}</WithRoom>
    </Screen>
  );
}

function RoomDetails({ room }: { room: Room }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const userId = useUserId();
  const navigate = useNavigate();
  const { showError, confirm } = useFeedback();
  const leave = useLeaveRoom(room.id);

  const askLeave = async () => {
    const last = room.members.length === 1;
    const yes = await confirm({
      title: t('rooms.leaveTitle', { name: room.name }),
      body: t(last ? 'rooms.leaveLastBody' : 'rooms.leaveBody'),
      action: t('rooms.leave'),
    });
    if (!yes) return;
    try {
      await leave.mutateAsync(undefined);
      // This page disappears together with the room.
      void navigate('/rooms', { replace: true });
    } catch (error) {
      showError(error);
    }
  };

  const schedule = [
    room.daily_enabled &&
      t('rooms.dailyAt', { time: formatTime(room.daily_time, language) }),
    room.weekly_enabled &&
      t('rooms.weeklyAt', {
        day: formatWeekday(room.weekly_day, language, 'long'),
        time: formatTime(room.weekly_time, language),
      }),
  ].filter((line) => line !== false);

  return (
    <>
      <PageHeader title={room.name}>
        {room.owner_id === userId && (
          <Link
            to={`/rooms/${room.id}/edit`}
            aria-label={t('rooms.edit')}
            className="grid size-12 place-items-center rounded-full bg-soft"
          >
            <Settings2 className="size-6" aria-hidden="true" />
          </Link>
        )}
      </PageHeader>
      <div className="grid gap-8">
        <Summary room={room} />
        <Invite room={room} />
        <section>
          <h2 className="mb-2 text-lg font-bold">{t('rooms.summaries')}</h2>
          <ul className="grid gap-1 text-muted">
            {schedule.map((line) => (
              <li key={line}>{line}</li>
            ))}
            {schedule.length === 0 && <li>{t('rooms.noSummaries')}</li>}
          </ul>
        </section>
        <Button look="danger" busy={leave.isPending} onClick={() => void askLeave()}>
          {t('rooms.leave')}
        </Button>
      </div>
    </>
  );
}

function Summary({ room }: { room: Room }) {
  const { t } = useTranslation();
  const userId = useUserId();
  const today = useToday();
  const [days, setDays] = useState<1 | 7>(1);
  const query = useRoomSummary(room.id, addDays(today, 1 - days), today);
  return (
    <section aria-label={t('rooms.progress')}>
      <ChoiceGroup
        legend={t('rooms.period')}
        hideLegend
        value={days}
        onChange={setDays}
        choices={[
          { value: 1, label: t('day.today') },
          { value: 7, label: t('rooms.lastWeek') },
        ]}
      />
      <div className="mt-4">
        <Loaded query={query} rows={2}>
          {(members) => (
            <ul className="grid gap-3">
              {members.map((member) => (
                <li key={member.user_id}>
                  <Link
                    to={
                      member.user_id === userId
                        ? '/day'
                        : `/day/${today}?person=${member.user_id}`
                    }
                    className="flex items-center gap-4 rounded-3xl bg-soft p-4"
                  >
                    <Avatar name={member.display_name} url={member.avatar_url} />
                    <span className="grid min-w-0 flex-1 gap-1.5">
                      <span className="flex justify-between gap-3 font-semibold">
                        <span className="truncate">
                          {member.user_id === userId
                            ? t('common.you')
                            : member.display_name}
                        </span>
                        <span dir="ltr">{member.percent}%</span>
                      </span>
                      <ProgressBar
                        value={member.percent}
                        label={t('home.friendProgress', { name: member.display_name })}
                      />
                      <span className="flex justify-between gap-3 text-sm text-muted">
                        <span>
                          {member.total
                            ? t('rooms.doneOf', {
                                done: member.done,
                                total: member.total,
                              })
                            : t('rooms.noTasks')}
                        </span>
                        {member.workouts_total > 0 && (
                          <span className="flex items-center gap-1">
                            <Dumbbell className="size-4" aria-hidden="true" />
                            <span className="sr-only">{t('nav.workout')}</span>
                            <bdi dir="ltr">
                              {member.workouts_done}/{member.workouts_total}
                            </bdi>
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </div>
      <p className="mt-3 text-sm text-muted">{t('rooms.privateNote')}</p>
    </section>
  );
}

function Invite({ room }: { room: Room }) {
  const { t } = useTranslation();
  const { toast } = useFeedback();
  const share = async () => {
    const result = await shareText(
      t('rooms.inviteText', { code: showCode(room.invite_code) }),
      inviteLink(room.invite_code),
    );
    if (result === 'copied') toast(t('common.copied'));
    if (result === 'failed') toast(t('errors.copy'));
  };
  const copy = async () =>
    toast(
      t((await copyText(showCode(room.invite_code))) ? 'common.copied' : 'errors.copy'),
    );
  return (
    <section className="grid gap-4 rounded-3xl bg-brand-soft p-5 text-center">
      <h2 className="text-lg font-bold">{t('rooms.invite')}</h2>
      <p
        dir="ltr"
        className="text-3xl font-bold tracking-widest text-brand-ink select-all"
        data-testid="invite-code"
      >
        {showCode(room.invite_code)}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Button look="plain" onClick={() => void copy()}>
          <Copy className="size-5" aria-hidden="true" />
          {t('common.copy')}
        </Button>
        <Button onClick={() => void share()}>
          <Share2 className="size-5" aria-hidden="true" />
          {t('common.share')}
        </Button>
      </div>
    </section>
  );
}

export function EditRoomPage() {
  return (
    <Screen>
      <WithRoom>{(room) => <EditRoom key={room.id} room={room} />}</WithRoom>
    </Screen>
  );
}

function EditRoom({ room }: { room: Room }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { toast, showError, confirm } = useFeedback();
  const update = useUpdateRoom(room.id);
  const reset = useResetInviteCode(room.id);
  const remove = useDeleteRoom(room.id);

  const askReset = async () => {
    const yes = await confirm({
      title: t('rooms.resetTitle'),
      body: t('rooms.resetBody'),
      action: t('rooms.reset'),
    });
    if (!yes) return;
    reset.mutate(undefined, {
      onSuccess: () => toast(t('rooms.resetDone')),
      onError: showError,
    });
  };
  const askDelete = async () => {
    const yes = await confirm({
      title: t('rooms.deleteTitle', { name: room.name }),
      body: t('rooms.deleteBody'),
      action: t('rooms.delete'),
    });
    if (!yes) return;
    try {
      await remove.mutateAsync(undefined);
      // This page disappears together with the room.
      void navigate('/rooms', { replace: true });
    } catch (error) {
      showError(error);
    }
  };

  return (
    <>
      <PageHeader title={t('rooms.edit')} />
      <RoomForm
        room={room}
        busy={update.isPending}
        action={t('common.save')}
        onSubmit={(settings) =>
          update.mutate(settings, {
            onSuccess: () => {
              toast(t('rooms.saved'));
              void navigate(`/rooms/${room.id}`, { replace: true });
            },
            onError: showError,
          })
        }
      />
      <div className="mt-8 grid gap-3 border-t border-line pt-8">
        <Button look="plain" busy={reset.isPending} onClick={() => void askReset()}>
          <RefreshCw className="size-5" aria-hidden="true" />
          {t('rooms.reset')}
        </Button>
        <Button look="danger" busy={remove.isPending} onClick={() => void askDelete()}>
          {t('rooms.delete')}
        </Button>
      </div>
    </>
  );
}

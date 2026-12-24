import { ChevronRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Empty, Loaded, useFeedback } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import { Avatar } from '../../components/ui';
import { useCreateRoom, useRooms, type Room } from '../../data/rooms';
import { JoinForm } from './JoinForm';
import { RoomForm } from './RoomForm';

export function RoomsPage() {
  const { t } = useTranslation();
  const query = useRooms();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  return (
    <Screen>
      <PageHeader title={t('rooms.title')} back={false} />
      <div className="grid gap-8">
        <Loaded query={query} rows={2}>
          {(rooms) =>
            rooms.length === 0 ? (
              <Empty art="🤝" title={t('rooms.none')} body={t('rooms.noneBody')} />
            ) : (
              <ul className="grid gap-3">
                {rooms.map((room) => (
                  <li key={room.id}>
                    <RoomLink room={room} />
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
        <Link
          to="/rooms/new"
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-white shadow-card"
        >
          <Plus className="size-6" aria-hidden="true" />
          {t('rooms.create')}
        </Link>
        <section className="rounded-3xl border border-line p-5">
          <h2 className="mb-4 text-lg font-bold">{t('rooms.haveCode')}</h2>
          <JoinForm
            onJoined={(room) => {
              toast(t('rooms.joined', { name: room.name }));
              void navigate(`/rooms/${room.id}`);
            }}
          />
        </section>
      </div>
    </Screen>
  );
}

function RoomLink({ room }: { room: Room }) {
  const { t } = useTranslation();
  return (
    <Link
      to={`/rooms/${room.id}`}
      className="flex items-center gap-4 rounded-3xl bg-soft p-5 transition active:scale-[0.99]"
    >
      <span className="grid min-w-0 flex-1 gap-2">
        <span className="truncate text-lg font-bold">{room.name}</span>
        <span className="flex items-center gap-2 text-sm text-muted">
          <span className="flex -space-x-2 rtl:space-x-reverse">
            {room.members.slice(0, 4).map((member) => (
              <Avatar
                key={member.id}
                name={member.display_name}
                url={member.avatar_url}
                className="size-8 rounded-full text-sm ring-2 ring-soft"
              />
            ))}
          </span>
          {t('rooms.members', { count: room.members.length })}
        </span>
      </span>
      <ChevronRight className="size-5 text-muted rtl:-scale-x-100" aria-hidden="true" />
    </Link>
  );
}

export function NewRoomPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showError } = useFeedback();
  const create = useCreateRoom();
  return (
    <Screen>
      <PageHeader title={t('rooms.create')} />
      <RoomForm
        busy={create.isPending}
        action={t('rooms.create')}
        onSubmit={(settings) =>
          create.mutate(settings, {
            onSuccess: (room) => void navigate(`/rooms/${room.id}`, { replace: true }),
            onError: showError,
          })
        }
      />
    </Screen>
  );
}

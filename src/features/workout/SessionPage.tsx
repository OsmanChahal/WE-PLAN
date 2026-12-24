import { Play } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Empty, Loaded } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import { useMe } from '../../data/profile';
import {
  isFinished,
  sessionDate,
  useWorkoutSession,
  type FullSession,
} from '../../data/workouts';
import { useLanguage } from '../../i18n';
import { formatDate } from '../../lib/dates';
import { ExerciseThumb } from '../figure/ExerciseAnimation';
import { useAmount } from './amount';
import { isExerciseKey } from './library';
import { Player } from './Player';

export function SessionPage() {
  return (
    <Screen>
      <WithSession>{(session) => <Overview session={session} />}</WithSession>
    </Screen>
  );
}

/** The workout itself. It has its own address, so going back leaves it. */
export function PlayPage() {
  const { sessionId = '' } = useParams();
  const query = useWorkoutSession(sessionId);
  // Keeps the figure and the counter steady while the data is saved and reloaded.
  if (query.data) return <Player session={query.data} />;
  return (
    <Screen nav={false}>
      <WithSession>{() => null}</WithSession>
    </Screen>
  );
}

function WithSession({ children }: { children: (session: FullSession) => ReactNode }) {
  const { t } = useTranslation();
  const { sessionId = '' } = useParams();
  const query = useWorkoutSession(sessionId);
  return (
    <Loaded query={query}>
      {(session) =>
        session ? (
          children(session)
        ) : (
          <>
            <PageHeader title={t('workout.title')} />
            <Empty art="🏋️" title={t('workout.gone')} />
          </>
        )
      }
    </Loaded>
  );
}

function Overview({ session }: { session: FullSession }) {
  const { t } = useTranslation(['app', 'exercises']);
  const language = useLanguage();
  const amount = useAmount();
  const { data: me } = useMe();
  const gender = me?.settings.gender ?? 'male';
  const started = session.workout_exercises.some((item) => item.sets_done > 0);
  const finished = isFinished(session);
  return (
    <>
      <PageHeader title={t(`workout.focus.${session.focus}`)} />
      <p className="-mt-3 mb-5 text-muted">
        {formatDate(sessionDate(session), language)} ·{' '}
        {t('workout.minutes', { count: session.estimated_minutes })}
      </p>
      <Link
        to={`/workout/session/${session.id}/play`}
        className="mb-7 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-white shadow-card"
      >
        <Play className="size-5 fill-current" aria-hidden="true" />
        {t(
          finished
            ? 'workout.again'
            : started
              ? 'workout.continue'
              : 'workout.startSession',
        )}
      </Link>
      <ol className="grid gap-3">
        {session.workout_exercises.map((item) =>
          isExerciseKey(item.exercise_key) ? (
            <li key={item.id}>
              <Link
                to={`/workout/exercises/${item.exercise_key}`}
                className="flex items-center gap-4 rounded-3xl bg-soft p-3"
              >
                <ExerciseThumb
                  exercise={item.exercise_key}
                  gender={gender}
                  className="h-18 w-24 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {t(`exercises:${item.exercise_key}.name`)}
                  </span>
                  <span className="block text-sm text-muted">{amount(item)}</span>
                </span>
              </Link>
            </li>
          ) : null,
        )}
      </ol>
    </>
  );
}

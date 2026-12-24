import { Check, ChevronRight, Library, Play, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Loaded } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import { Pattern } from '../../components/Pattern';
import { cx, ProgressBar } from '../../components/ui';
import { useMe } from '../../data/profile';
import { useToday } from '../../data/useToday';
import {
  isFinished,
  sessionDate,
  useActivePlan,
  type Session,
} from '../../data/workouts';
import { useLanguage } from '../../i18n';
import { formatDate } from '../../lib/dates';
import { ExerciseAnimation } from '../figure/ExerciseAnimation';

type Plan = NonNullable<ReturnType<typeof useActivePlan>['data']>;

export function WorkoutPage() {
  const { t } = useTranslation();
  const query = useActivePlan();
  return (
    <Screen>
      <PageHeader title={t('workout.title')} back={false}>
        <Link
          to="/workout/exercises"
          aria-label={t('workout.library')}
          className="grid size-12 place-items-center rounded-full bg-soft"
        >
          <Library className="size-6" aria-hidden="true" />
        </Link>
      </PageHeader>
      <Loaded query={query}>
        {(plan) => (plan ? <PlanView plan={plan} /> : <NoPlan />)}
      </Loaded>
    </Screen>
  );
}

function NoPlan() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  return (
    <div className="grid gap-6 text-center">
      <ExerciseAnimation
        exercise="jumping_jack"
        gender={me?.settings.gender ?? 'male'}
        className="h-72"
      />
      <div>
        <h2 className="text-2xl font-bold">{t('workout.noPlan')}</h2>
        <p className="mt-2 text-balance text-muted">{t('workout.noPlanBody')}</p>
      </div>
      <Link
        to="/workout/setup"
        className="flex min-h-14 items-center justify-center rounded-2xl bg-brand font-semibold text-white shadow-card"
      >
        {t('workout.start')}
      </Link>
    </div>
  );
}

function PlanView({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const today = useToday();
  const { sessions } = plan;
  const done = sessions.filter(isFinished).length;
  const percent = sessions.length ? Math.round((done / sessions.length) * 100) : 0;
  const upcoming = sessions.filter(
    (session) => !isFinished(session) && sessionDate(session) >= today,
  );
  const next = upcoming[0];
  const over = !next;

  return (
    <div className="grid gap-8">
      {next && (
        <Link
          to={`/workout/session/${next.id}`}
          className="relative overflow-hidden rounded-[2rem] bg-card-green p-6 text-white shadow-card transition active:scale-[0.99]"
        >
          <Pattern className="text-white/8" />
          <span className="relative block font-medium">
            {sessionDate(next) === today
              ? t('day.today')
              : formatDate(sessionDate(next), language)}
          </span>
          <span className="relative mt-1 block text-2xl font-bold">
            {t(`workout.focus.${next.focus}`)}
          </span>
          <span className="relative mt-1 block">
            {t('workout.minutes', { count: next.estimated_minutes })}
          </span>
          <span className="relative mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white px-5 font-semibold text-card-green">
            <Play className="size-5 fill-current" aria-hidden="true" />
            {t('workout.open')}
          </span>
        </Link>
      )}

      {over && (
        <div className="grid gap-4 rounded-3xl bg-soft p-6 text-center">
          <p className="text-xl font-bold">{t('workout.planOver')}</p>
          <p className="text-muted">{t('workout.planOverBody')}</p>
          <Link
            to="/workout/setup"
            className="flex min-h-12 items-center justify-center rounded-2xl bg-brand font-semibold text-white"
          >
            {t('workout.newPlan')}
          </Link>
        </div>
      )}

      <section className="grid gap-3">
        <div className="flex justify-between font-semibold">
          <h2>{t('workout.planProgress')}</h2>
          <span>{t('rooms.doneOf', { done, total: sessions.length })}</span>
        </div>
        <ProgressBar value={percent} label={t('workout.planProgress')} />
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">{t('workout.schedule')}</h2>
        <ul className="grid gap-2">
          {sessions.map((session) => (
            <li key={session.id}>
              <SessionLink session={session} today={today} />
            </li>
          ))}
        </ul>
      </section>

      <Link
        to="/workout/setup"
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-soft px-5 font-semibold"
      >
        <SlidersHorizontal className="size-5" aria-hidden="true" />
        {t('workout.change')}
      </Link>
      <p className="text-sm text-muted">{t('workout.safety')}</p>
    </div>
  );
}

function SessionLink({ session, today }: { session: Session; today: string }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const finished = isFinished(session);
  const date = sessionDate(session);
  return (
    <Link
      to={`/workout/session/${session.id}`}
      className="flex min-h-16 items-center gap-4 rounded-2xl bg-soft px-4 py-3"
    >
      <span
        className={cx(
          'grid size-9 shrink-0 place-items-center rounded-full border-2',
          finished ? 'border-card-green bg-card-green text-white' : 'border-control',
        )}
      >
        {finished && (
          <Check
            className="size-5"
            strokeWidth={3}
            role="img"
            aria-label={t('tasks.status.done')}
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t(`workout.focus.${session.focus}`)}</span>
        <span className="block text-sm text-muted">
          {date === today
            ? t('day.today')
            : formatDate(date, language, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
          {' · '}
          {t('workout.minutes', { count: session.estimated_minutes })}
          {!finished && date < today && ` · ${t('workout.missed')}`}
        </span>
      </span>
      <ChevronRight className="size-5 text-muted rtl:-scale-x-100" aria-hidden="true" />
    </Link>
  );
}

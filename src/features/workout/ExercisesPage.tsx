import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Empty } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import { useMe } from '../../data/profile';
import { ExerciseAnimation, ExerciseThumb } from '../figure/ExerciseAnimation';
import { exerciseKeys, exercises, isExerciseKey, type ExerciseKey } from './library';

const groups = ['abs', 'upper', 'lower', 'cardio', 'mobility'] as const;

export function ExercisesPage() {
  const { t } = useTranslation(['app', 'exercises']);
  const { data: me } = useMe();
  const gender = me?.settings.gender ?? 'male';
  return (
    <Screen>
      <PageHeader title={t('workout.library')} />
      <div className="grid gap-8">
        {groups.map((group) => (
          <section key={group}>
            <h2 className="mb-3 text-lg font-bold">{t(`workout.groups.${group}`)}</h2>
            <ul className="grid grid-cols-2 gap-3">
              {exerciseKeys
                .filter((key) => exercises[key].group === group)
                .map((key) => (
                  <li key={key} className="grid">
                    <Link
                      to={`/workout/exercises/${key}`}
                      className="rounded-3xl bg-soft p-3 pb-4 text-center font-semibold transition active:scale-[0.98]"
                    >
                      <ExerciseThumb
                        exercise={key}
                        gender={gender}
                        className="mb-1 aspect-[4/3] w-full"
                      />
                      {t(`exercises:${key}.name`)}
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Screen>
  );
}

export function ExercisePage() {
  const { t } = useTranslation(['app', 'exercises']);
  const { key } = useParams();
  const { data: me } = useMe();
  if (!isExerciseKey(key)) {
    return (
      <Screen>
        <PageHeader title={t('workout.library')} />
        <Empty art="🔍" title={t('workout.unknownExercise')} />
      </Screen>
    );
  }
  return (
    <Screen>
      <PageHeader title={t(`exercises:${key}.name`)} />
      <ExerciseAnimation
        key={key}
        exercise={key}
        gender={me?.settings.gender ?? 'male'}
        className="h-80"
      />
      <h2 className="mt-6 mb-3 text-lg font-bold">{t('workout.how')}</h2>
      <Steps exercise={key} />
    </Screen>
  );
}

export function Steps({ exercise }: { exercise: ExerciseKey }) {
  const { t } = useTranslation('exercises');
  const steps = t(`${exercise}.steps`, { returnObjects: true });
  return (
    <ol className="grid gap-3">
      {steps.map((step, index) => (
        <li key={step} className="flex gap-3">
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink"
          >
            {index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}

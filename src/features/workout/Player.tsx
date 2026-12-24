import { Check, Play, Plus, SkipForward, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useFeedback } from '../../components/feedback';
import { Screen } from '../../components/layout';
import { Button, IconButton, ProgressBar } from '../../components/ui';
import { useMe } from '../../data/profile';
import {
  useFinishSession,
  useSaveSets,
  type ExerciseRow,
  type FullSession,
} from '../../data/workouts';
import { ExerciseAnimation } from '../figure/ExerciseAnimation';
import { Steps } from './ExercisesPage';
import { exercises, isExerciseKey, type ExerciseKey } from './library';
import { useCountdown } from './useCountdown';
import { useWakeLock } from './useWakeLock';

type Item = ExerciseRow & { exercise_key: ExerciseKey };

export function Player({ session }: { session: FullSession }) {
  const { t } = useTranslation(['app', 'exercises']);
  const navigate = useNavigate();
  const { showError } = useFeedback();
  const { data: me } = useMe();
  const saveSets = useSaveSets();
  const finishSession = useFinishSession();
  useWakeLock();

  const items = session.workout_exercises.filter((item): item is Item =>
    isExerciseKey(item.exercise_key),
  );
  // Continues where it stopped. A finished workout starts again from the beginning.
  const [progress, setProgress] = useState(() => {
    const index = items.findIndex((item) => item.sets_done < item.sets);
    return index < 0
      ? { index: 0, sets: 0 }
      : { index, sets: items[index]?.sets_done ?? 0 };
  });
  const [finished, setFinished] = useState(false);

  const item = items[progress.index];
  const rest = useCountdown(() => navigator.vibrate?.(200));
  const hold = useCountdown(() => {
    navigator.vibrate?.([200, 100, 200]);
    completeSet();
  });

  const finish = () => {
    finishSession.mutate(session.id, {
      onSuccess: () => setFinished(true),
      onError: showError,
    });
  };

  const goToNext = () => {
    hold.stop();
    if (progress.index + 1 < items.length) {
      setProgress({ index: progress.index + 1, sets: 0 });
    } else {
      finish();
    }
  };

  function completeSet() {
    if (!item) return;
    hold.stop();
    const sets = progress.sets + 1;
    saveSets.mutate({ id: item.id, setsDone: sets }, { onError: showError });
    const last = sets >= item.sets && progress.index + 1 >= items.length;
    if (!last && item.rest_seconds > 0) rest.start(item.rest_seconds);
    if (sets >= item.sets) goToNext();
    else setProgress({ ...progress, sets });
  }

  if (finished || !item) {
    return (
      <Screen nav={false} className="flex min-h-dvh flex-col text-center">
        <div className="my-auto grid justify-items-center gap-4">
          <span className="grid size-28 animate-rise place-items-center rounded-full bg-card-green text-white">
            <Check className="size-16" strokeWidth={3} aria-hidden="true" />
          </span>
          <h1 className="text-3xl font-bold">{t('workout.finished')}</h1>
          <p className="text-balance text-muted">{t('workout.finishedBody')}</p>
        </div>
        <Button onClick={() => void navigate('/workout', { replace: true })}>
          {t('common.done')}
        </Button>
      </Screen>
    );
  }

  const { perSide } = exercises[item.exercise_key];
  const holdSeconds = (item.seconds ?? 0) * (perSide ? 2 : 1);
  const name = t(`exercises:${item.exercise_key}.name`);
  const secondSide = perSide && hold.running && hold.left <= (item.seconds ?? 0);

  return (
    <Screen nav={false} className="flex min-h-dvh flex-col">
      <header className="mb-3 flex items-center gap-4">
        <IconButton
          label={t('workout.exit')}
          onClick={() =>
            void navigate(`/workout/session/${session.id}`, { replace: true })
          }
        >
          <X className="size-6" aria-hidden="true" />
        </IconButton>
        <div className="flex-1">
          <ProgressBar
            value={Math.round((progress.index / items.length) * 100)}
            label={t('workout.planProgress')}
          />
        </div>
        <span className="font-semibold" dir="ltr">
          {progress.index + 1} / {items.length}
        </span>
      </header>

      <ExerciseAnimation
        key={item.exercise_key}
        exercise={item.exercise_key}
        gender={me?.settings.gender ?? 'male'}
        className="min-h-72 flex-1"
      />

      <div className="mt-4 text-center" aria-live="polite">
        {rest.running && (
          <p className="font-semibold text-brand-ink">{t('workout.restNext')}</p>
        )}
        <h1 className="text-2xl font-bold">{name}</h1>
        <p className="text-muted">
          {t('workout.set', { set: progress.sets + 1, total: item.sets })}
          {perSide && ` · ${t(secondSide ? 'workout.otherSide' : 'workout.eachSide')}`}
        </p>
      </div>

      <p
        role="timer"
        className="my-3 text-center text-5xl font-extrabold tabular-nums"
        data-testid="counter"
      >
        {rest.running
          ? formatSeconds(rest.left)
          : item.seconds
            ? formatSeconds(hold.running ? hold.left : holdSeconds)
            : t('workout.reps', { count: item.reps ?? 0 })}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {rest.running ? (
          <>
            <Button look="plain" onClick={() => rest.addTime(15)}>
              <Plus className="size-5" aria-hidden="true" />
              {t('workout.seconds', { count: 15 })}
            </Button>
            <Button onClick={rest.stop}>{t('workout.skipRest')}</Button>
          </>
        ) : (
          <>
            <Button look="plain" onClick={goToNext} disabled={finishSession.isPending}>
              <SkipForward className="size-5" aria-hidden="true" />
              {t('workout.skip')}
            </Button>
            {item.seconds && !hold.running ? (
              <Button onClick={() => hold.start(holdSeconds)}>
                <Play className="size-5 fill-current" aria-hidden="true" />
                {t('workout.startTimer')}
              </Button>
            ) : (
              <Button onClick={completeSet} busy={finishSession.isPending}>
                <Check className="size-5" aria-hidden="true" />
                {t('workout.setDone')}
              </Button>
            )}
          </>
        )}
      </div>

      <details className="mt-5 rounded-3xl bg-soft p-5">
        <summary className="font-semibold">{t('workout.how')}</summary>
        <div className="mt-4">
          <Steps exercise={item.exercise_key} />
        </div>
      </details>
    </Screen>
  );
}

function formatSeconds(total: number): string {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

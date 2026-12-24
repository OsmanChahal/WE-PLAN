import { useTranslation } from 'react-i18next';
import { exercises, isExerciseKey } from './library';

/** "3 × 12 reps", "2 × 30 s each side" and so on. */
export function useAmount() {
  const { t } = useTranslation();
  return (item: {
    exercise_key: string;
    sets: number;
    reps: number | null;
    seconds: number | null;
  }): string => {
    const amount = item.seconds
      ? t('workout.seconds', { count: item.seconds })
      : t('workout.reps', { count: item.reps ?? 0 });
    const side =
      isExerciseKey(item.exercise_key) && exercises[item.exercise_key].perSide
        ? ` ${t('workout.eachSide')}`
        : '';
    return `${item.sets} × ${amount}${side}`;
  };
}

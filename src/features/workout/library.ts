import type { Database } from '../../lib/database.types';
import type exercisesEn from '../../i18n/exercises.en.json';

export type FitnessAnswers = Omit<
  Database['public']['Tables']['fitness_profiles']['Row'],
  'user_id' | 'updated_at'
>;
export type Goal = FitnessAnswers['goals'][number];
export type Level = FitnessAnswers['level'];
export type Equipment = FitnessAnswers['equipment'][number];
export type Injury = FitnessAnswers['injuries'][number];

export type ExerciseKey = keyof typeof exercisesEn;
export type ExerciseGroup = 'abs' | 'upper' | 'lower' | 'cardio' | 'mobility';

export interface Exercise {
  group: ExerciseGroup;
  /** 1 is for beginners, 3 for advanced. */
  level: 1 | 2 | 3;
  /** Counted repetitions, or held for a time. */
  measure: 'reps' | 'seconds';
  /** Done once for each side of the body. */
  perSide?: boolean;
  /** Everything in the list is needed. "machine" exists only in a gym. */
  needs?: (Equipment | 'machine')[];
  /** Left out for people with these injuries. */
  avoid?: Injury[];
  /** Also suitable before the main part. */
  warmup?: boolean;
}

export const exercises: Record<ExerciseKey, Exercise> = {
  crunch: { group: 'abs', level: 1, measure: 'reps', avoid: ['neck', 'back'] },
  reverse_crunch: { group: 'abs', level: 1, measure: 'reps', avoid: ['back'] },
  dead_bug: { group: 'abs', level: 1, measure: 'reps' },
  plank: { group: 'abs', level: 1, measure: 'seconds', avoid: ['shoulder'] },
  bird_dog: {
    group: 'abs',
    level: 1,
    measure: 'reps',
    avoid: ['wrist', 'knee', 'shoulder'],
  },
  side_plank: {
    group: 'abs',
    level: 2,
    measure: 'seconds',
    perSide: true,
    avoid: ['shoulder', 'neck'],
  },
  leg_raise: { group: 'abs', level: 2, measure: 'reps', avoid: ['back'] },
  flutter_kicks: { group: 'abs', level: 2, measure: 'seconds', avoid: ['back', 'neck'] },
  bicycle_crunch: { group: 'abs', level: 2, measure: 'reps', avoid: ['neck', 'back'] },
  russian_twist: { group: 'abs', level: 2, measure: 'reps', avoid: ['back'] },
  hollow_hold: {
    group: 'abs',
    level: 3,
    measure: 'seconds',
    avoid: ['back', 'neck', 'shoulder'],
  },
  hanging_knee_raise: {
    group: 'abs',
    level: 3,
    measure: 'reps',
    needs: ['pull_up_bar'],
    avoid: ['shoulder', 'wrist'],
  },

  squat: { group: 'lower', level: 1, measure: 'reps', avoid: ['knee', 'ankle'] },
  glute_bridge: { group: 'lower', level: 1, measure: 'reps' },
  calf_raise: { group: 'lower', level: 1, measure: 'reps', avoid: ['ankle'] },
  wall_sit: { group: 'lower', level: 1, measure: 'seconds', avoid: ['knee'] },
  lunge: {
    group: 'lower',
    level: 2,
    measure: 'reps',
    perSide: true,
    avoid: ['knee', 'ankle'],
  },
  goblet_squat: {
    group: 'lower',
    level: 2,
    measure: 'reps',
    needs: ['dumbbells'],
    avoid: ['knee', 'ankle', 'back'],
  },
  romanian_deadlift: {
    group: 'lower',
    level: 2,
    measure: 'reps',
    needs: ['dumbbells'],
    avoid: ['back'],
  },
  leg_press: {
    group: 'lower',
    level: 1,
    measure: 'reps',
    needs: ['machine'],
    avoid: ['knee', 'back'],
  },

  knee_push_up: {
    group: 'upper',
    level: 1,
    measure: 'reps',
    avoid: ['wrist', 'shoulder', 'knee'],
  },
  push_up: { group: 'upper', level: 2, measure: 'reps', avoid: ['wrist', 'shoulder'] },
  band_pull_apart: {
    group: 'upper',
    level: 1,
    measure: 'reps',
    needs: ['bands'],
    avoid: ['shoulder'],
  },
  biceps_curl: {
    group: 'upper',
    level: 1,
    measure: 'reps',
    needs: ['dumbbells'],
    avoid: ['wrist'],
  },
  dumbbell_row: {
    group: 'upper',
    level: 1,
    measure: 'reps',
    needs: ['dumbbells'],
    avoid: ['back', 'shoulder'],
  },
  shoulder_press: {
    group: 'upper',
    level: 2,
    measure: 'reps',
    needs: ['dumbbells'],
    avoid: ['shoulder', 'neck', 'back'],
  },
  bench_press: {
    group: 'upper',
    level: 2,
    measure: 'reps',
    needs: ['dumbbells', 'bench'],
    avoid: ['shoulder', 'wrist'],
  },
  triceps_dip: {
    group: 'upper',
    level: 2,
    measure: 'reps',
    needs: ['bench'],
    avoid: ['shoulder', 'wrist'],
  },
  lat_pulldown: {
    group: 'upper',
    level: 1,
    measure: 'reps',
    needs: ['machine'],
    avoid: ['shoulder'],
  },
  pull_up: {
    group: 'upper',
    level: 3,
    measure: 'reps',
    needs: ['pull_up_bar'],
    avoid: ['shoulder', 'wrist'],
  },

  march: { group: 'cardio', level: 1, measure: 'seconds', warmup: true },
  jumping_jack: {
    group: 'cardio',
    level: 1,
    measure: 'seconds',
    warmup: true,
    avoid: ['knee', 'ankle', 'shoulder'],
  },
  high_knees: {
    group: 'cardio',
    level: 2,
    measure: 'seconds',
    avoid: ['knee', 'ankle', 'back'],
  },
  mountain_climber: {
    group: 'cardio',
    level: 2,
    measure: 'seconds',
    avoid: ['wrist', 'shoulder', 'knee'],
  },
  burpee: {
    group: 'cardio',
    level: 3,
    measure: 'reps',
    avoid: ['back', 'knee', 'shoulder', 'wrist', 'ankle'],
  },
  treadmill_run: {
    group: 'cardio',
    level: 1,
    measure: 'seconds',
    needs: ['machine'],
    avoid: ['knee', 'ankle'],
  },

  arm_circles: {
    group: 'mobility',
    level: 1,
    measure: 'seconds',
    warmup: true,
    avoid: ['shoulder'],
  },
  cat_cow: {
    group: 'mobility',
    level: 1,
    measure: 'seconds',
    avoid: ['wrist', 'knee', 'neck'],
  },
  child_pose: {
    group: 'mobility',
    level: 1,
    measure: 'seconds',
    avoid: ['knee', 'ankle'],
  },
  cobra: {
    group: 'mobility',
    level: 1,
    measure: 'seconds',
    avoid: ['back', 'wrist', 'neck'],
  },
  hamstring_stretch: {
    group: 'mobility',
    level: 1,
    measure: 'seconds',
    avoid: ['back'],
  },
  knee_hug: { group: 'mobility', level: 1, measure: 'seconds' },
};

export const exerciseKeys = Object.keys(exercises) as ExerciseKey[];

export function isExerciseKey(key: string | undefined): key is ExerciseKey {
  return key !== undefined && Object.hasOwn(exercises, key);
}

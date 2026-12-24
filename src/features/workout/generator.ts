import type { Database } from '../../lib/database.types';
import { addDays, weekday, type IsoDate } from '../../lib/dates';
import {
  exerciseKeys,
  exercises,
  type ExerciseGroup,
  type ExerciseKey,
  type FitnessAnswers,
  type Goal,
  type Level,
} from './library';

/**
 * Builds a four-week plan from someone's answers. It is a set of fixed rules, so the
 * same answers always give the same plan and it costs nothing to run.
 */

export type Focus = Database['public']['Tables']['workout_sessions']['Row']['focus'];

export interface PlannedExercise {
  key: ExerciseKey;
  sets: number;
  reps?: number;
  seconds?: number;
  rest: number;
}

export interface PlannedSession {
  date: IsoDate;
  focus: Focus;
  minutes: number;
  exercises: PlannedExercise[];
}

export const planDays = 28;

const focusByGoal: Record<Goal, Focus[]> = {
  abs: ['abs', 'full_body'],
  fitness: ['full_body', 'cardio'],
  strength: ['upper', 'lower'],
  fat_loss: ['cardio', 'full_body'],
  flexibility: ['mobility', 'full_body'],
};

const effort: Record<
  Level,
  { level: 1 | 2 | 3; sets: number; reps: number; seconds: number; rest: number }
> = {
  beginner: { level: 1, sets: 2, reps: 10, seconds: 20, rest: 45 },
  intermediate: { level: 2, sets: 3, reps: 12, seconds: 30, rest: 40 },
  advanced: { level: 3, sets: 4, reps: 15, seconds: 45, rest: 30 },
};

const secondsPerRep = 3;
const maxSets = 5;

export function exerciseSeconds(item: {
  key: ExerciseKey;
  sets: number;
  reps?: number | null;
  seconds?: number | null;
  rest: number;
}): number {
  const once = item.seconds ?? (item.reps ?? 0) * secondsPerRep;
  const sides = exercises[item.key].perSide ? 2 : 1;
  return item.sets * (once * sides + item.rest);
}

/** Exercises this person can do safely with what they have. */
export function suitable(answers: FitnessAnswers): ExerciseKey[] {
  return exerciseKeys.filter((key) => {
    const { needs = [], avoid = [] } = exercises[key];
    const hasEverything =
      answers.location === 'gym' ||
      needs.every((need) => need !== 'machine' && answers.equipment.includes(need));
    return hasEverything && !avoid.some((injury) => answers.injuries.includes(injury));
  });
}

/** Takes turns between the goals, and avoids the same focus twice in a row. */
export function focusRotation(goals: Goal[], length: number): Focus[] {
  const lists = goals.map((goal) => focusByGoal[goal]);
  const pool: Focus[] = [];
  for (let i = 0; i < 2; i++) {
    for (const list of lists) {
      const focus = list[i];
      if (focus && !pool.includes(focus)) pool.push(focus);
    }
  }
  return Array.from({ length }, (_, i) => pool[i % pool.length] ?? 'full_body');
}

const groupsByFocus: Record<Focus, ExerciseGroup[]> = {
  abs: ['abs'],
  full_body: ['lower', 'upper', 'abs', 'cardio'],
  upper: ['upper', 'abs'],
  lower: ['lower', 'abs'],
  cardio: ['cardio', 'lower'],
  mobility: ['mobility'],
};

/** Starts a list at a different place each time, so sessions vary. */
function rotate<T>(list: T[], by: number): T[] {
  if (list.length === 0) return list;
  const start = by % list.length;
  return [...list.slice(start), ...list.slice(0, start)];
}

/** Takes one exercise from each group in turn until all are used. */
function mix(groups: ExerciseKey[][]): ExerciseKey[] {
  const longest = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, i) =>
    groups.flatMap((group) => group[i] ?? []),
  ).flat();
}

function buildSession(
  answers: FitnessAnswers,
  focus: Focus,
  index: number,
  week: number,
): Omit<PlannedSession, 'date'> {
  const base = effort[answers.level];
  const allowed = suitable(answers);
  const budget = answers.session_minutes * 60;

  const plan = (key: ExerciseKey): PlannedExercise => {
    const isTimed = exercises[key].measure === 'seconds';
    // A little more every week.
    return {
      key,
      sets: base.sets,
      ...(isTimed
        ? { seconds: base.seconds + week * 5 }
        : { reps: base.reps + week * 2 }),
      rest: base.rest,
    };
  };
  const easy = (key: ExerciseKey): PlannedExercise => ({
    key,
    sets: 1,
    seconds: 40,
    rest: 10,
  });

  const warmup = rotate(
    allowed.filter((key) => exercises[key].warmup),
    index,
  )
    .slice(0, 2)
    .map(easy);
  const cooldown = rotate(
    allowed.filter(
      (key) => exercises[key].group === 'mobility' && !exercises[key].warmup,
    ),
    index,
  )
    .slice(0, focus === 'mobility' ? 0 : 2)
    .map(easy);

  const warmupKeys = warmup.map((item) => item.key);
  const atLevel = (key: ExerciseKey) => exercises[key].level <= base.level;
  const byGroup = (group: ExerciseGroup) => {
    const list = allowed.filter(
      (key) => exercises[key].group === group && !warmupKeys.includes(key),
    );
    // Those at the person's own level come first. Harder ones are never offered.
    const own = list.filter((key) => exercises[key].level === base.level);
    const easier = list.filter((key) => atLevel(key) && !own.includes(key));
    return [...rotate(own, index), ...rotate(easier, index)];
  };

  const main = mix(groupsByFocus[focus].map(byGroup));
  // Strong abs need regular work, so the goal adds two exercises to every session.
  const extra =
    answers.goals.includes('abs') && focus !== 'mobility'
      ? byGroup('abs').slice(0, 2)
      : [];
  const fallback = mix((['abs', 'lower', 'upper', 'mobility'] as const).map(byGroup));
  const cooldownKeys = cooldown.map((item) => item.key);
  const candidates = [...new Set([...main.slice(0, 2), ...extra, ...main])].filter(
    (key) => !cooldownKeys.includes(key),
  );
  if (candidates.length < 3) {
    candidates.push(
      ...fallback.filter(
        (key) => !candidates.includes(key) && !cooldownKeys.includes(key),
      ),
    );
  }

  const total = (items: PlannedExercise[]) =>
    items.reduce((sum, item) => sum + exerciseSeconds(item), 0);
  const chosen: PlannedExercise[] = [];
  let left = budget - total(warmup) - total(cooldown);
  for (const key of candidates) {
    const item = plan(key);
    if (chosen.length > 0 && exerciseSeconds(item) > left) continue;
    chosen.push(item);
    left -= exerciseSeconds(item);
  }
  // Fills a long session with extra sets rather than unsuitable exercises.
  for (let added = true; added;) {
    added = false;
    for (const item of chosen) {
      const oneSet = exerciseSeconds({ ...item, sets: 1 });
      if (item.sets < maxSets && oneSet <= left) {
        item.sets++;
        left -= oneSet;
        added = true;
      }
    }
  }

  const all = [...warmup, ...chosen, ...cooldown];
  return { focus, exercises: all, minutes: Math.max(1, Math.round(total(all) / 60)) };
}

export function generatePlan(answers: FitnessAnswers, start: IsoDate): PlannedSession[] {
  const dates = Array.from({ length: planDays }, (_, i) => addDays(start, i)).filter(
    (date) => answers.training_days.includes(weekday(date)),
  );
  const rotation = focusRotation(answers.goals, dates.length);
  return dates.map((date, index) => ({
    date,
    ...buildSession(
      answers,
      rotation[index] ?? 'full_body',
      index,
      Math.floor((Date.parse(date) - Date.parse(start)) / (7 * 86_400_000)),
    ),
  }));
}

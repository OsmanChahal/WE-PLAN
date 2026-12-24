import { describe, expect, it } from 'vitest';
import {
  exerciseSeconds,
  focusRotation,
  generatePlan,
  planDays,
  suitable,
} from '../../src/features/workout/generator';
import {
  exercises,
  type FitnessAnswers,
  type Goal,
  type Injury,
  type Level,
} from '../../src/features/workout/library';
import { addDays, weekday } from '../../src/lib/dates';

const start = '2027-01-01';
const answers = (change: Partial<FitnessAnswers> = {}): FitnessAnswers => ({
  goals: ['fitness', 'abs'],
  location: 'home',
  equipment: ['mat'],
  level: 'beginner',
  training_days: [0, 2, 4],
  session_minutes: 30,
  preferred_time: '18:00',
  injuries: [],
  ...change,
});

const goals: Goal[] = ['abs', 'fitness', 'strength', 'fat_loss', 'flexibility'];
const levels: Level[] = ['beginner', 'intermediate', 'advanced'];
const injuries: Injury[] = ['back', 'knee', 'shoulder', 'wrist', 'neck', 'ankle'];

/** Every goal, place, level and length, with no injury, each one, and all of them. */
function* everyKindOfPerson(): Generator<FitnessAnswers> {
  for (const goal of goals)
    for (const location of ['home', 'gym'] as const)
      for (const level of levels)
        for (const session_minutes of [15, 30, 45, 60])
          for (const hurt of [[], ...injuries.map((injury) => [injury]), injuries])
            yield answers({
              goals: [goal],
              location,
              level,
              session_minutes,
              injuries: hurt,
              equipment: [],
            });
}

describe('every possible plan', () => {
  it('is safe, possible, long enough and never too long', () => {
    const problems = new Set<string>();
    const levelNumber = { beginner: 1, intermediate: 2, advanced: 3 };
    for (const person of everyKindOfPerson()) {
      const who = `${person.goals[0]} ${person.location} ${person.level} ${person.session_minutes} [${person.injuries.join()}]`;
      for (const session of generatePlan(person, start)) {
        const keys = session.exercises.map((item) => item.key);
        if (keys.length < 3) problems.add(`${who}: only ${keys.length} exercises`);
        if (new Set(keys).size !== keys.length) problems.add(`${who}: repeats`);
        for (const item of session.exercises) {
          const { avoid = [], needs = [], level } = exercises[item.key];
          if (avoid.some((injury) => person.injuries.includes(injury)))
            problems.add(`${who}: ${item.key} is unsafe`);
          if (person.location === 'home' && needs.length > 0)
            problems.add(`${who}: ${item.key} needs equipment`);
          if (level > levelNumber[person.level])
            problems.add(`${who}: ${item.key} is too hard`);
          if (item.sets < 1 || item.sets > 5)
            problems.add(`${who}: ${item.sets} sets of ${item.key}`);
          if ((item.reps === undefined) === (item.seconds === undefined))
            problems.add(`${who}: ${item.key} needs either repetitions or a time`);
        }
        const seconds = session.exercises.reduce(
          (sum, item) => sum + exerciseSeconds(item),
          0,
        );
        if (seconds > person.session_minutes * 60 * 1.1)
          problems.add(`${who}: ${Math.round(seconds / 60)} minutes is too long`);
      }
    }
    expect([...problems]).toEqual([]);
  });
});

it('trains only on the chosen days for four weeks', () => {
  const plan = generatePlan(answers(), start);
  expect(plan).toHaveLength(12);
  expect(plan.every(({ date }) => [0, 2, 4].includes(weekday(date)))).toBe(true);
  expect(plan.at(-1)?.date.localeCompare(addDays(start, planDays))).toBe(-1);
});

it('works on abs in every session when that is a goal', () => {
  const plan = generatePlan(answers(), start);
  for (const session of plan) {
    const abs = session.exercises.filter(({ key }) => exercises[key].group === 'abs');
    expect(abs.length).toBeGreaterThanOrEqual(2);
  }
});

it('gets a little harder every week', () => {
  const plan = generatePlan(answers({ training_days: [5] }), start);
  const hardest = plan.map((session) =>
    Math.max(...session.exercises.map((item) => item.reps ?? 0)),
  );
  expect(hardest).toEqual([10, 12, 14, 16]);
});

it('varies the focus and the exercises', () => {
  expect(focusRotation(['fitness', 'abs'], 5)).toEqual([
    'full_body',
    'abs',
    'cardio',
    'full_body',
    'abs',
  ]);
  const plan = generatePlan(answers(), start);
  const used = new Set(
    plan.flatMap((session) => session.exercises.map(({ key }) => key)),
  );
  expect(used.size).toBeGreaterThan(12);
});

it('uses home equipment only when it is there, and machines only in a gym', () => {
  expect(suitable(answers())).not.toContain('biceps_curl');
  expect(suitable(answers({ equipment: ['dumbbells'] }))).toContain('biceps_curl');
  expect(suitable(answers({ equipment: ['dumbbells'] }))).not.toContain('bench_press');
  expect(suitable(answers({ equipment: ['bench', 'dumbbells'] }))).not.toContain(
    'leg_press',
  );
  expect(suitable(answers({ location: 'gym' }))).toContain('leg_press');
});

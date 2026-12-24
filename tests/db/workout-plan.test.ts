import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, it } from 'vitest';
import { createDatabase, createRoom, first, joinRoom, queryAs, signUp } from './setup';

let db: PGlite;
let osman: string;

beforeEach(async () => {
  db = await createDatabase();
  osman = await signUp(db, 'Osman');
});

const plan = (startsOn: string, dates: string[], title = 'Abs') => ({
  goals: ['abs'],
  location: 'home',
  level: 'beginner',
  starts_on: startsOn,
  ends_on: '2027-02-28',
  sessions: dates.map((date) => ({
    date,
    time: '18:00',
    title,
    focus: 'abs',
    minutes: 30,
    exercises: [
      { key: 'plank', sets: 3, seconds: 30, rest: 45 },
      { key: 'crunch', sets: 3, reps: 12, rest: 45 },
    ],
  })),
});
const create = (userId: string, value: object) =>
  queryAs(db, userId, 'select public.create_workout_plan($1)', [value]);

it('creates a task for every session, and exercises in order', async () => {
  await create(osman, plan('2027-01-01', ['2027-01-03', '2027-01-05']));
  const tasks = await queryAs(
    db,
    osman,
    'select title, kind, due_time, remind_before from public.tasks',
  );
  expect(tasks).toHaveLength(2);
  expect(tasks[0]).toEqual({
    title: 'Abs',
    kind: 'workout',
    due_time: '18:00:00',
    remind_before: 15,
  });
  const exercises = await queryAs(
    db,
    osman,
    `select e.exercise_key, e.position, e.reps, e.seconds from public.workout_exercises e
     join public.workout_sessions s on s.id = e.session_id
     where s.session_date = '2027-01-03' order by e.position`,
  );
  expect(exercises).toEqual([
    { exercise_key: 'plank', position: 0, reps: null, seconds: 30 },
    { exercise_key: 'crunch', position: 1, reps: 12, seconds: null },
  ]);
});

it('replaces upcoming workouts but keeps finished ones', async () => {
  await create(osman, plan('2027-01-01', ['2027-01-03', '2027-01-05'], 'Old'));
  const session = first(
    await queryAs<{ id: string }>(
      db,
      osman,
      `select id from public.workout_sessions where session_date = '2027-01-03'`,
    ),
  );
  await queryAs(db, osman, 'select public.complete_workout_session($1)', [session.id]);
  await create(osman, plan('2027-01-03', ['2027-01-06'], 'New'));

  const tasks = await queryAs(
    db,
    osman,
    'select title, status from public.tasks order by due_date',
  );
  expect(tasks).toEqual([
    { title: 'Old', status: 'done' },
    { title: 'New', status: 'todo' },
  ]);
  const { rows } = await db.query(
    'select is_active from public.workout_plans order by 1',
  );
  expect(rows).toEqual([{ is_active: false }, { is_active: true }]);
});

it('saves nothing when one part of the plan is invalid', async () => {
  const broken = plan('2027-01-01', ['2027-01-03', '2027-01-05']);
  broken.sessions[1]?.exercises.push({ key: 'plank', sets: 0, seconds: 30, rest: 45 });
  await expect(create(osman, broken)).rejects.toThrow(/check constraint/);
  await expect(create(osman, plan('2027-01-01', []))).rejects.toThrow('invalid_plan');
  expect(await queryAs(db, osman, 'select * from public.tasks')).toEqual([]);
});

it('refuses finishing another person’s workout', async () => {
  const friend = await signUp(db, 'Friend');
  const room = await createRoom(db, osman);
  await joinRoom(db, friend, room.invite_code);
  await create(osman, plan('2027-01-01', ['2027-01-03']));
  const { id } = first(
    (await db.query<{ id: string }>('select id from public.workout_sessions')).rows,
  );
  await expect(
    queryAs(db, friend, 'select public.complete_workout_session($1)', [id]),
  ).rejects.toThrow('session_not_found');
});

it('deletes the account with everything in it', async () => {
  await create(osman, plan('2027-01-01', ['2027-01-03']));
  await queryAs(db, osman, 'select public.delete_account()');
  for (const table of ['profiles', 'tasks', 'workout_plans', 'workout_exercises']) {
    const { rows } = await db.query(`select 1 from public.${table}`);
    expect(rows).toEqual([]);
  }
});

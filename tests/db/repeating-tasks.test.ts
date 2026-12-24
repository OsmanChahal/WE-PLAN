import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, weekday } from '../../src/lib/dates';
import {
  addTask,
  createDatabase,
  createRoom,
  first,
  joinRoom,
  queryAs,
  signUp,
} from './setup';

let db: PGlite;
let osman: string;
let friend: string;
let today: string;

beforeEach(async () => {
  db = await createDatabase();
  osman = await signUp(db, 'Osman');
  friend = await signUp(db, 'Friend');
  today = first(
    (
      await db.query<{ day: string }>(
        `select (now() at time zone 'UTC')::date::text as day`,
      )
    ).rows,
  ).day;
});

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const rule = (change: Record<string, unknown> = {}) => ({
  title: 'Read',
  color: 'blue',
  is_private: false,
  weekdays: everyDay,
  due_date: today,
  ...change,
});
const save = (value: object, fromTask: string | null = null, userId = osman) =>
  queryAs(db, userId, 'select public.save_task_series($1, $2)', [value, fromTask]);
const end = (task: string, keep: boolean, userId = osman) =>
  queryAs(db, userId, 'select public.end_task_series($1, $2)', [task, keep]);

interface Day {
  id: string;
  day: string;
  title: string;
  status: string;
  series_id: string | null;
}
const days = (userId = osman) =>
  queryAs<Day>(
    db,
    userId,
    `select id, due_date::text as day, title, status, series_id
     from public.tasks order by due_date, title`,
  );
const on = async (day: string) => {
  const task = (await days()).find((row) => row.day === day);
  if (!task) throw new Error(`No task on ${day}`);
  return task;
};
const nightly = () => db.query('select private.extend_all_series()');
/** Moves the whole series into the past, as if that many days had gone by. */
const letDaysPass = async (count: number) => {
  await db.query(
    `update public.task_series set starts_on = starts_on - $1::int,
       ends_on = ends_on - $1::int, created_until = created_until - $1::int`,
    [count],
  );
  await db.query('alter table public.tasks drop constraint tasks_series_day_key');
  await db.query(
    `update public.tasks set due_date = due_date - $1::int,
       series_date = series_date - $1::int`,
    [count],
  );
  await db.query(
    `alter table public.tasks
     add constraint tasks_series_day_key unique (series_id, series_date)`,
  );
};

describe('making days', () => {
  it('makes every day from today until 60 days ahead', async () => {
    await save(rule());
    const all = await days();
    expect(all).toHaveLength(61);
    expect(all[0]?.day).toBe(today);
    expect(all.at(-1)?.day).toBe(addDays(today, 60));
  });

  it('makes only the chosen weekdays, until the end date', async () => {
    const start = addDays(today, 1);
    const chosen = [weekday(addDays(start, 2)), weekday(addDays(start, 4))];
    await save(rule({ due_date: start, weekdays: chosen, ends_on: addDays(start, 9) }));
    expect((await days()).map(({ day }) => day)).toEqual(
      [2, 4, 9].map((count) => addDays(start, count)),
    );
  });

  it('never fills in days before today', async () => {
    await save(rule({ due_date: addDays(today, -100) }));
    expect((await days())[0]?.day).toBe(today);
  });

  it('adds new days every night, no day twice, and none after the end', async () => {
    await save(rule());
    await save(rule({ title: 'Short', ends_on: addDays(today, 2) }));
    await nightly();
    expect(await days()).toHaveLength(61 + 3);
    await letDaysPass(5);
    await nightly();
    await nightly();
    const all = await days();
    expect(all.filter(({ title }) => title === 'Read')).toHaveLength(66);
    expect(all.filter(({ title }) => title === 'Short')).toHaveLength(3);
    expect(all.at(-1)?.day).toBe(addDays(today, 60));
  });

  it('does not bring back a deleted day', async () => {
    await save(rule());
    const gone = await on(addDays(today, 3));
    await queryAs(db, osman, 'delete from public.tasks where id = $1', [gone.id]);
    await letDaysPass(1);
    await nightly();
    expect((await days()).map(({ day }) => day)).not.toContain(addDays(today, 2));
  });

  it('refuses no days, an end before the start, and a reminder without a time', async () => {
    await expect(save(rule({ weekdays: [] }))).rejects.toThrow(/check constraint/);
    await expect(save(rule({ ends_on: addDays(today, -1) }))).rejects.toThrow(
      /check constraint/,
    );
    await expect(save(rule({ remind_before: 5 }))).rejects.toThrow(/check constraint/);
    expect(await days()).toEqual([]);
  });
});

describe('changing', () => {
  it('turns an ordinary task into a repeating one, starting with itself', async () => {
    const id = await addTask(db, osman, { title: 'Once', due_date: today });
    await save(rule({ title: 'Always', status: 'done' }), id);
    const all = await days();
    expect(all).toHaveLength(61);
    expect(all[0]).toMatchObject({ id, title: 'Always', status: 'done' });
    expect(all[1]).toMatchObject({ title: 'Always', status: 'todo' });
  });

  it('changes this and future days, and leaves earlier and finished ones', async () => {
    await save(rule());
    const finished = await on(addDays(today, 7));
    await queryAs(db, osman, `update public.tasks set status = 'done' where id = $1`, [
      finished.id,
    ]);
    const opened = await on(addDays(today, 5));
    await save(rule({ title: 'New', due_date: opened.day }), opened.id);

    const titles = new Map((await days()).map(({ day, title }) => [day, title]));
    expect(titles.size).toBe(61);
    expect(titles.get(addDays(today, 4))).toBe('Read');
    expect(titles.get(addDays(today, 5))).toBe('New');
    expect(titles.get(addDays(today, 6))).toBe('New');
    expect(titles.get(addDays(today, 7))).toBe('Read');
    expect(titles.get(addDays(today, 8))).toBe('New');
    expect((await on(opened.day)).id).toBe(opened.id);
  });

  it('keeps unfinished days that have already passed', async () => {
    await save(rule());
    await letDaysPass(5);
    const old = await on(addDays(today, -4));
    await save(rule({ title: 'New', due_date: old.day }), old.id);
    const all = await days();
    expect(all.filter(({ day }) => day < today).map(({ title }) => title)).toEqual([
      'Read',
      'New',
      'Read',
      'Read',
      'Read',
    ]);
    expect(all.filter(({ day }) => day >= today)).toHaveLength(61);
    expect(
      all.filter(({ day }) => day >= today).every(({ title }) => title === 'New'),
    ).toBe(true);
  });

  it('moves only the open day, and gives the others new weekdays', async () => {
    await save(rule());
    const opened = await on(today);
    const only = weekday(addDays(today, 3));
    await save(rule({ weekdays: [only], due_date: addDays(today, 1) }), opened.id);
    const all = await days();
    expect(all[0]).toMatchObject({ id: opened.id, day: addDays(today, 1) });
    expect(all.slice(1).every(({ day }) => weekday(day) === only)).toBe(true);
    expect(all).toHaveLength(1 + 9);
  });
});

describe('stopping', () => {
  it('keeps the open day as an ordinary task', async () => {
    await save(rule());
    const opened = await on(addDays(today, 2));
    await end(opened.id, true);
    await nightly();
    const all = await days();
    expect(all.map(({ day }) => day)).toEqual([0, 1, 2].map((n) => addDays(today, n)));
    expect(all[2]?.series_id).toBeNull();
  });

  it('deletes the open day and those after it, but not the past', async () => {
    await save(rule());
    await letDaysPass(3);
    await end((await on(today)).id, false);
    await nightly();
    expect((await days()).map(({ day }) => day)).toEqual(
      [-3, -2, -1].map((n) => addDays(today, n)),
    );
  });

  it('leaves nothing behind when stopped on its first day', async () => {
    await save(rule());
    await end((await on(today)).id, false);
    expect(await days()).toEqual([]);
    expect((await db.query('select 1 from public.task_series')).rows).toEqual([]);
  });
});

describe('with friends', () => {
  beforeEach(async () => {
    const room = await createRoom(db, osman);
    await joinRoom(db, friend, room.invite_code);
  });

  it('shows friends the days but never the rule, and refuses their changes', async () => {
    await save(rule());
    const task = await on(today);
    expect(await days(friend)).toHaveLength(61);
    expect(await queryAs(db, friend, 'select * from public.task_series')).toEqual([]);
    await expect(save(rule(), task.id, friend)).rejects.toThrow('task_not_found');
    await expect(end(task.id, false, friend)).rejects.toThrow('task_not_found');
    await expect(
      addTask(db, friend, { series_id: task.series_id, series_date: '2030-01-01' }),
    ).rejects.toThrow(/foreign key/);
    expect(await days()).toHaveLength(61);
  });

  it('hides private repeats, and counts one day in a daily summary', async () => {
    await save(rule());
    await save(rule({ title: 'Secret', is_private: true }));
    expect((await days(friend)).some(({ title }) => title === 'Secret')).toBe(false);
    const { rows: rooms } = await db.query<{ id: string }>('select id from public.rooms');
    const summary = await queryAs(
      db,
      friend,
      'select total from public.room_summary($1, $2, $2)',
      [first(rooms).id, today],
    );
    expect(summary[0]).toEqual({ total: 1 });
  });
});

it('sends a reminder for each repeated day', async () => {
  await queryAs(
    db,
    osman,
    `select public.save_push_subscription('https://fcm.googleapis.com/x', 'k', 'a')`,
  );
  const tomorrow = addDays(today, 1);
  await save(rule({ due_time: '09:00', remind_before: 0 }));
  for (const day of [tomorrow, addDays(today, 2)]) {
    const { rows } = await db.query(
      'select kind from private.due_notifications($1::timestamptz)',
      [`${day}T09:00:00Z`],
    );
    expect(rows).toEqual([{ kind: 'reminder' }]);
  }
});

it('deletes repeats together with the account', async () => {
  await save(rule());
  await queryAs(db, osman, 'select public.delete_account()');
  expect((await db.query('select 1 from public.task_series')).rows).toEqual([]);
  expect((await db.query('select 1 from public.tasks')).rows).toEqual([]);
});

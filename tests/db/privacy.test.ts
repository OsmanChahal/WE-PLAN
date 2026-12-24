import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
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
let stranger: string;
let sharedTask: string;
let privateTask: string;

beforeAll(async () => {
  db = await createDatabase();
  osman = await signUp(db, 'Osman');
  friend = await signUp(db, 'Friend');
  stranger = await signUp(db, 'Stranger');
  const room = await createRoom(db, osman);
  await joinRoom(db, friend, room.invite_code);
  sharedTask = await addTask(db, osman, { title: 'Shared' });
  privateTask = await addTask(db, osman, { title: 'Secret', is_private: true });
});

describe('default permissions', () => {
  it('turns on row level security for every table', async () => {
    const { rows } = await db.query(
      `select relname from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it('gives visitors who are not signed in no access to any table or function', async () => {
    const { rows: tables } = await db.query(
      `select relname from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'
         and has_table_privilege('anon', oid, 'select, insert, update, delete')`,
    );
    const { rows: functions } = await db.query(
      `select proname from pg_proc
       where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
         and has_function_privilege('anon', oid, 'execute')`,
    );
    expect(tables).toEqual([]);
    expect(functions).toEqual([]);
    await expect(queryAs(db, null, 'select * from public.tasks')).rejects.toThrow(
      /permission denied/,
    );
  });

  it('keeps internal functions and the sent log away from signed-in people', async () => {
    await expect(
      queryAs(db, osman, 'select * from public.notification_log'),
    ).rejects.toThrow(/permission denied/);
    await expect(
      queryAs(
        db,
        osman,
        `select * from private.summarize_room(gen_random_uuid(), '2027-01-01', '2027-01-02')`,
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('tasks', () => {
  const titles = async (userId: string) =>
    (
      await queryAs<{ title: string }>(
        db,
        userId,
        'select title from public.tasks where owner_id = $1 order by title',
        [osman],
      )
    ).map((row) => row.title);

  it('shows the owner everything, a room member only shared tasks, a stranger nothing', async () => {
    expect(await titles(osman)).toEqual(['Secret', 'Shared']);
    expect(await titles(friend)).toEqual(['Shared']);
    expect(await titles(stranger)).toEqual([]);
  });

  it('tells friends to reload when a task becomes private', async () => {
    const hiddenAt = async () =>
      first(
        await queryAs<{ tasks_hidden_at: Date | null }>(
          db,
          friend,
          'select tasks_hidden_at from public.profiles where id = $1',
          [osman],
        ),
      ).tasks_hidden_at;
    const id = await addTask(db, osman, { title: 'Later private' });
    await queryAs(db, osman, `update public.tasks set title = 'Edited' where id = $1`, [
      id,
    ]);
    expect(await hiddenAt()).toBeNull();
    await queryAs(db, osman, 'update public.tasks set is_private = true where id = $1', [
      id,
    ]);
    expect(await hiddenAt()).toBeInstanceOf(Date);
    await queryAs(db, osman, 'delete from public.tasks where id = $1', [id]);
  });

  it('ignores edits and deletes by a room member', async () => {
    const edited = await queryAs(
      db,
      friend,
      `update public.tasks set title = 'Hacked' where id = $1 returning id`,
      [sharedTask],
    );
    const deleted = await queryAs(
      db,
      friend,
      'delete from public.tasks where id = $1 returning id',
      [sharedTask],
    );
    expect(edited).toEqual([]);
    expect(deleted).toEqual([]);
    expect(await titles(osman)).toContain('Shared');
  });

  it('refuses creating a task for someone else or giving one away', async () => {
    await expect(addTask(db, friend, { owner_id: osman })).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      queryAs(db, osman, 'update public.tasks set owner_id = $1 where id = $2', [
        friend,
        sharedTask,
      ]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('reactions', () => {
  const react = (userId: string, taskId: string, asUser = userId) =>
    queryAs(
      db,
      userId,
      `insert into public.reactions (task_id, user_id, emoji) values ($1, $2, '🔥') returning emoji`,
      [taskId, asUser],
    );

  it('lets a room member react to a shared task, visible to both', async () => {
    expect(await react(friend, sharedTask)).toHaveLength(1);
    const count = async (userId: string) =>
      (await queryAs(db, userId, 'select * from public.reactions')).length;
    expect(await count(osman)).toBe(1);
    expect(await count(stranger)).toBe(0);
  });

  it('refuses private tasks, own tasks, strangers and reacting as someone else', async () => {
    await expect(react(friend, privateTask)).rejects.toThrow(/row-level security/);
    await expect(react(osman, sharedTask)).rejects.toThrow(/row-level security/);
    await expect(react(stranger, sharedTask)).rejects.toThrow(/row-level security/);
    await expect(react(friend, sharedTask, stranger)).rejects.toThrow(
      /row-level security/,
    );
  });
});

describe('personal data', () => {
  it('shows profiles to room members only, and settings to nobody else', async () => {
    const names = async (userId: string) =>
      (await queryAs(db, userId, 'select id from public.profiles')).length;
    expect(await names(friend)).toBe(2);
    expect(await names(stranger)).toBe(1);

    const settings = await queryAs<{ user_id: string }>(
      db,
      friend,
      'select user_id from public.user_settings',
    );
    expect(settings).toEqual([{ user_id: friend }]);
  });

  it('keeps fitness answers private', async () => {
    await queryAs(
      db,
      osman,
      `insert into public.fitness_profiles
         (goals, location, level, training_days, session_minutes, preferred_time, injuries)
       values ('{abs,fitness}', 'home', 'beginner', '{0,2,4}', 30, '18:00', '{knee}')`,
    );
    const read = (userId: string) =>
      queryAs(db, userId, 'select * from public.fitness_profiles');
    expect(await read(osman)).toHaveLength(1);
    expect(await read(friend)).toEqual([]);
  });

  it('keeps workout plans private and refuses sessions on another person’s plan', async () => {
    const plan = first(
      await queryAs<{ id: string }>(
        db,
        osman,
        `insert into public.workout_plans (goals, location, level, starts_on, ends_on)
         values ('{abs}', 'home', 'beginner', '2027-01-01', '2027-01-28') returning id`,
      ),
    );
    expect(await queryAs(db, friend, 'select * from public.workout_plans')).toEqual([]);

    const addSession = (userId: string, taskId: string | null) =>
      queryAs(
        db,
        userId,
        `insert into public.workout_sessions
           (plan_id, task_id, session_date, focus, estimated_minutes)
         values ($1, $2, '2027-01-03', 'abs', 30) returning id`,
        [plan.id, taskId],
      );
    await expect(addSession(friend, null)).rejects.toThrow(/foreign key/);
    const friendTask = await addTask(db, friend);
    await expect(addSession(osman, friendTask)).rejects.toThrow(/foreign key/);
    expect(await addSession(osman, null)).toHaveLength(1);
  });

  it('keeps push addresses private and moves a phone to whoever signed in last', async () => {
    const save = (userId: string) =>
      queryAs(
        db,
        userId,
        `select public.save_push_subscription('https://push.example/abc', 'key', 'auth')`,
      );
    const read = (userId: string) =>
      queryAs(db, userId, 'select * from public.push_subscriptions');

    await save(osman);
    expect(await read(osman)).toHaveLength(1);
    expect(await read(friend)).toEqual([]);

    await save(friend);
    expect(await read(osman)).toEqual([]);
    expect(await read(friend)).toHaveLength(1);
  });
});

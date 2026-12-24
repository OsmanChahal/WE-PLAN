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
let roomId: string;

beforeAll(async () => {
  db = await createDatabase();
  osman = await signUp(db, 'Osman');
  friend = await signUp(db, 'Friend');
  const room = await createRoom(db, osman);
  roomId = room.id;
  await joinRoom(db, friend, room.invite_code);
});

interface TaskState {
  status: string;
  progress: number;
  completed_at: Date | null;
}

describe('task progress', () => {
  const read = async (id: string) =>
    first(
      await queryAs<TaskState>(
        db,
        osman,
        'select status, progress, completed_at from public.tasks where id = $1',
        [id],
      ),
    );
  const update = async (id: string, change: string) => {
    await queryAs(db, osman, `update public.tasks set ${change} where id = $1`, [id]);
    return read(id);
  };

  it('keeps status, progress and completion time in agreement', async () => {
    const id = await addTask(db, osman, { due_date: '2030-01-01' });
    expect(await read(id)).toEqual({ status: 'todo', progress: 0, completed_at: null });
    expect(await update(id, 'progress = 48')).toMatchObject({
      status: 'progress',
      progress: 48,
    });

    const done = await update(id, 'progress = 100');
    expect(done).toMatchObject({ status: 'done', completed_at: expect.any(Date) });
    const renamed = await update(id, `title = 'Renamed'`);
    expect(renamed.completed_at).toEqual(done.completed_at);

    expect(await update(id, `status = 'progress'`)).toEqual({
      status: 'progress',
      progress: 50,
      completed_at: null,
    });
    expect(await update(id, `status = 'done'`)).toMatchObject({ progress: 100 });
    expect(await update(id, 'progress = 30')).toMatchObject({ status: 'progress' });
    expect(await update(id, `status = 'todo'`)).toMatchObject({ progress: 0 });
  });

  it('accepts a task created as already done', async () => {
    const id = await addTask(db, osman, { due_date: '2030-01-01', status: 'done' });
    expect(await read(id)).toMatchObject({ status: 'done', progress: 100 });
  });

  it('refuses a blank title and a reminder without a time', async () => {
    await expect(addTask(db, osman, { title: '   ' })).rejects.toThrow(
      /check constraint/,
    );
    await expect(addTask(db, osman, { remind_before: 10 })).rejects.toThrow(
      /check constraint/,
    );
  });
});

describe('room summary', () => {
  const summary = (userId: string, from: string, to = from) =>
    queryAs(db, userId, 'select * from public.room_summary($1, $2, $3)', [
      roomId,
      from,
      to,
    ]);

  it('counts each member and leaves private tasks out, even for their owner', async () => {
    await addTask(db, osman, { status: 'done' });
    await addTask(db, osman, { status: 'done', kind: 'workout' });
    await addTask(db, osman);
    await addTask(db, osman, { is_private: true });
    await addTask(db, osman, { due_date: '2027-01-11' });

    const expected = [
      {
        user_id: osman,
        done: 2,
        total: 3,
        percent: 67,
        workouts_done: 1,
        workouts_total: 1,
      },
      { user_id: friend, done: 0, total: 0, percent: 0, workouts_total: 0 },
    ];
    expect(await summary(osman, '2027-01-10')).toMatchObject(expected);
    expect(await summary(friend, '2027-01-10')).toMatchObject(expected);
  });

  it('covers a whole week, including both end days', async () => {
    expect(await summary(friend, '2027-01-10', '2027-01-16')).toMatchObject([
      { done: 2, total: 4, percent: 50 },
      { total: 0 },
    ]);
  });

  it('refuses outsiders and backwards dates', async () => {
    const stranger = await signUp(db, 'Stranger');
    await expect(summary(stranger, '2027-01-10')).rejects.toThrow('not_room_member');
    await expect(summary(osman, '2027-01-10', '2027-01-09')).rejects.toThrow(
      'invalid_date_range',
    );
  });
});

describe('sent log', () => {
  it('cannot record the same summary twice, but allows the next day', async () => {
    const log = (date: string) =>
      db.query(
        `insert into public.notification_log (user_id, kind, reference_id, for_date)
         values ($1, 'daily_summary', $2, $3)`,
        [osman, roomId, date],
      );
    await log('2027-01-10');
    await expect(log('2027-01-10')).rejects.toThrow(/duplicate key/);
    await log('2027-01-11');
  });
});

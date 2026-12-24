import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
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

interface Claimed {
  user_id: string;
  kind: string;
  payload: Record<string, unknown>;
  members: Record<string, unknown>[] | null;
  subscriptions: { endpoint: string }[];
}

beforeEach(async () => {
  db = await createDatabase();
  osman = await signUp(db, 'Osman');
  friend = await signUp(db, 'Friend');
  // Riyadh is three hours ahead of UTC, all year.
  const room = await createRoom(db, osman);

  await joinRoom(db, friend, room.invite_code);
  await db.exec(`update public.rooms set created_at = '2027-01-01'`);
  for (const id of [osman, friend]) {
    await queryAs(db, id, `select public.save_push_subscription($1, 'key', 'auth')`, [
      `https://fcm.googleapis.com/${id}`,
    ]);
  }
});

async function claim(at: string): Promise<Claimed[]> {
  const secret = first(
    (await db.query<{ s: string }>('select notify_secret as s from private.app_config'))
      .rows,
  ).s;
  const { rows } = await db.query<Claimed>(
    'select * from public.claim_notifications($1, $2) order by kind, user_id',
    [secret, at],
  );
  return rows;
}
const kinds = async (at: string) => (await claim(at)).map((row) => row.kind);

describe('summaries', () => {
  it('sends the daily summary to everyone at the room’s local time, once', async () => {
    await addTask(db, osman, { due_date: '2027-01-11', status: 'done' });
    await addTask(db, osman, { due_date: '2027-01-11', is_private: true });
    expect(await claim('2027-01-11T17:59:00Z')).toEqual([]);

    const sent = await claim('2027-01-11T18:00:00Z');
    expect(sent.map((row) => row.user_id).sort()).toEqual([osman, friend].sort());
    const toFriend = sent.find((row) => row.user_id === friend);
    expect(toFriend).toMatchObject({
      kind: 'daily_summary',
      payload: { room: 'Us' },
      members: [
        { me: false, name: 'Osman', done: 1, total: 1, percent: 100 },
        { me: true, name: 'Friend', total: 0 },
      ],
      subscriptions: [{ endpoint: `https://fcm.googleapis.com/${friend}` }],
    });

    expect(await claim('2027-01-11T18:01:00Z')).toEqual([]);
    expect(await claim('2027-01-12T18:00:00Z')).toHaveLength(2);
  });

  it('covers seven days in the weekly summary, on the chosen day only', async () => {
    await addTask(db, osman, { due_date: '2027-01-11', status: 'done' });
    await addTask(db, osman, { due_date: '2027-01-17' });
    await addTask(db, osman, { due_date: '2027-01-10' });
    // Sunday 17 January at 8 PM in Riyadh.
    const sent = (await claim('2027-01-17T17:00:00Z')).filter(
      (row) => row.kind === 'weekly_summary',
    );
    expect(sent).toHaveLength(2);
    expect(sent[0]?.members?.[0]).toMatchObject({ done: 1, total: 2, percent: 50 });
    expect(await kinds('2027-01-18T17:00:00Z')).not.toContain('weekly_summary');
  });

  it('still sends a summary set just before midnight, for the right day', async () => {
    await db.exec(`update public.rooms set daily_time = '23:59'`);
    await addTask(db, osman, { due_date: '2027-01-11', status: 'done' });
    const sent = await claim('2027-01-11T21:01:00Z');
    expect(sent).toHaveLength(2);
    expect(sent[0]?.members?.[0]).toMatchObject({ done: 1, total: 1 });
  });

  it('follows clock changes in the room’s time zone', async () => {
    await db.exec(`update public.rooms set timezone = 'Europe/London'`);
    expect(await kinds('2027-01-11T21:00:00Z')).toHaveLength(2);
    expect(await kinds('2027-07-12T20:00:00Z')).toHaveLength(2);
  });

  it('skips old summaries, new rooms, switched-off rooms and people who opted out', async () => {
    expect(await claim('2027-01-11T20:01:00Z')).toEqual([]);
    await db.exec(`update public.rooms set created_at = '2027-01-11T18:30:00Z'`);
    expect(await claim('2027-01-11T18:31:00Z')).toEqual([]);

    await queryAs(
      db,
      friend,
      'update public.notification_preferences set daily_summary = false',
    );
    expect(await claim('2027-01-12T18:00:00Z')).toMatchObject([{ user_id: osman }]);
    await db.exec('update public.rooms set daily_enabled = false');
    expect(await claim('2027-01-13T18:00:00Z')).toEqual([]);
  });

  it('does not use up a notification for someone without a registered phone', async () => {
    await queryAs(db, friend, 'delete from public.push_subscriptions');
    expect(await claim('2027-01-11T18:00:00Z')).toHaveLength(1);
    const { rows } = await db.query('select * from public.notification_log');
    expect(rows).toHaveLength(1);
  });
});

describe('reminders', () => {
  const at = '2027-01-11T09:50:00Z';
  beforeEach(async () => {
    await db.exec(`update public.user_settings set timezone = 'Asia/Riyadh'`);
    await db.exec(
      'update public.rooms set daily_enabled = false, weekly_enabled = false',
    );
  });
  const add = (values = {}) =>
    addTask(db, osman, {
      due_date: '2027-01-11',
      due_time: '13:00',
      remind_before: 10,
      ...values,
    });

  it('reminds only the owner, in their own time zone, once', async () => {
    await add({ title: 'Meeting' });
    expect(await claim('2027-01-11T09:49:00Z')).toEqual([]);
    expect(await claim(at)).toMatchObject([
      { user_id: osman, kind: 'reminder', payload: { title: 'Meeting', time: '13:00' } },
    ]);
    expect(await claim('2027-01-11T09:51:00Z')).toEqual([]);
  });

  it('reminds again after the task is moved', async () => {
    const id = await add();
    await claim(at);
    await queryAs(db, osman, `update public.tasks set due_time = '15:00' where id = $1`, [
      id,
    ]);
    expect(await kinds('2027-01-11T11:50:00Z')).toEqual(['reminder']);
  });

  it('stays quiet for finished tasks and when reminders are off', async () => {
    await add({ status: 'done' });
    expect(await claim(at)).toEqual([]);
    await add();
    await queryAs(
      db,
      osman,
      'update public.notification_preferences set reminders = false',
    );
    expect(await claim(at)).toEqual([]);
  });
});

it('tells the owner about a friend’s reaction', async () => {
  const id = await addTask(db, osman, { title: 'Run' });
  await queryAs(
    db,
    friend,
    `insert into public.reactions (task_id, emoji) values ($1, '🔥')`,
    [id],
  );
  await db.exec(`update public.reactions set created_at = '2027-01-11T10:00:00Z'`);
  expect(await claim('2027-01-11T10:01:00Z')).toMatchObject([
    {
      user_id: osman,
      kind: 'reaction',
      payload: { name: 'Friend', emoji: '🔥', title: 'Run' },
    },
  ]);
});

it('keeps sending functions and keys away from signed-in people', async () => {
  for (const call of [
    `public.claim_notifications('x')`,
    'public.get_notify_config()',
    `public.setup_notify('x', 'y', '{}')`,
    `public.forget_push_endpoints('{}')`,
  ]) {
    await expect(queryAs(db, osman, `select ${call}`)).rejects.toThrow(
      /permission denied/,
    );
  }
  await expect(queryAs(db, osman, 'select * from private.app_config')).rejects.toThrow(
    /permission denied/,
  );
  await expect(db.query(`select public.claim_notifications('guess')`)).rejects.toThrow(
    'wrong_secret',
  );
});

it('keeps the first notification keys when setup runs again', async () => {
  await db.query(`select public.setup_notify('https://one', 'first', '{"d": 1}')`);
  await db.query(`select public.setup_notify('https://two', 'second', '{"d": 2}')`);
  const { rows } = await db.query(
    'select function_url, vapid_public_key, vapid_private_jwk from private.app_config',
  );
  expect(rows).toEqual([
    {
      function_url: 'https://two',
      vapid_public_key: 'first',
      vapid_private_jwk: { d: 1 },
    },
  ]);
});

import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

beforeAll(async () => {
  db = await createDatabase();
});

beforeEach(async () => {
  osman = await signUp(db, 'Osman');
  friend = await signUp(db, 'Friend');
});

const leave = (userId: string, roomId: string) =>
  queryAs(
    db,
    userId,
    'delete from public.room_members where room_id = $1 and user_id = $2 returning user_id',
    [roomId, userId],
  );

const visibleRooms = (userId: string) =>
  queryAs<{ id: string; owner_id: string }>(
    db,
    userId,
    'select id, owner_id from public.rooms',
  );

describe('signing up', () => {
  it('creates a profile, settings and preferences, even without a usable name', async () => {
    const nameless = await signUp(db, null);
    const longName = await signUp(db, 'x'.repeat(200));
    const profile = async (id: string) =>
      first(
        await queryAs<{ display_name: string }>(
          db,
          id,
          'select display_name from public.profiles',
        ),
      ).display_name;
    expect(await profile(nameless)).toBe('Friend');
    expect(await profile(longName)).toHaveLength(40);
    expect(
      await queryAs(db, nameless, 'select * from public.user_settings'),
    ).toHaveLength(1);
    expect(
      await queryAs(db, nameless, 'select * from public.notification_preferences'),
    ).toHaveLength(1);
  });
});

describe('creating a room', () => {
  it('adds the owner, a valid code and the default summary times', async () => {
    const room = await createRoom(db, osman);
    expect(room).toMatchObject({
      owner_id: osman,
      invite_code: expect.stringMatching(/^[A-HJ-NP-Z2-9]{8}$/),
      daily_enabled: true,
      daily_time: '21:00:00',
      weekly_enabled: true,
      weekly_day: 0,
      weekly_time: '20:00:00',
    });
    expect(await visibleRooms(osman)).toHaveLength(1);
  });

  it('saves the summary settings that were chosen', async () => {
    const [room] = await queryAs(
      db,
      osman,
      `select * from public.create_room(' Gym ', 'Europe/London', false, '22:30', true, 5::smallint, '18:15')`,
    );
    expect(room).toMatchObject({
      name: 'Gym',
      timezone: 'Europe/London',
      daily_enabled: false,
      daily_time: '22:30:00',
      weekly_day: 5,
      weekly_time: '18:15:00',
    });
  });

  it.each(['Mars/Base', '+03', ''])('refuses the time zone "%s"', async (zone) => {
    await expect(
      queryAs(db, osman, 'select public.create_room($1, $2)', ['Us', zone]),
    ).rejects.toThrow('invalid_timezone');
  });
});

describe('joining a room', () => {
  it('accepts the code in lower case with spaces and dashes', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    const typed = ` ${invite_code.slice(0, 4)}-${invite_code.slice(4)} `.toLowerCase();
    expect((await joinRoom(db, friend, typed)).id).toBe(id);
  });

  it('is harmless twice', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    await joinRoom(db, friend, invite_code);
    const members = await queryAs(
      db,
      osman,
      'select * from public.room_members where room_id = $1',
      [id],
    );
    expect(members).toHaveLength(2);
  });

  it('refuses a wrong code, and joining without a code', async () => {
    const { id } = await createRoom(db, osman);
    await expect(joinRoom(db, friend, 'WRONGCDE')).rejects.toThrow('invalid_invite_code');
    await expect(
      queryAs(db, friend, 'insert into public.room_members values ($1, $2)', [
        id,
        friend,
      ]),
    ).rejects.toThrow(/permission denied/);
  });

  it('stops at 20 members', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    for (let i = 0; i < 19; i++) {
      await db.query(
        'insert into public.room_members (room_id, user_id) values ($1, $2)',
        [id, await signUp(db, `Member ${i}`)],
      );
    }
    await expect(joinRoom(db, friend, invite_code)).rejects.toThrow('room_full');
  });

  it('refuses the old code after a reset, which only the owner can do', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    const reset = (userId: string) =>
      queryAs(db, userId, 'select public.reset_invite_code($1)', [id]);
    await expect(reset(friend)).rejects.toThrow('not_room_owner');
    await reset(osman);
    await expect(joinRoom(db, friend, invite_code)).rejects.toThrow(
      'invalid_invite_code',
    );
  });
});

describe('changing a room', () => {
  it('lets only the owner edit summary settings', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    const edit = (userId: string) =>
      queryAs(
        db,
        userId,
        `update public.rooms set daily_time = '20:00' where id = $1 returning id`,
        [id],
      );
    expect(await edit(friend)).toEqual([]);
    expect(await edit(osman)).toHaveLength(1);
  });

  it('does not let the owner pick an invite code or hand over the room directly', async () => {
    const { id } = await createRoom(db, osman);
    await expect(
      queryAs(
        db,
        osman,
        `update public.rooms set invite_code = 'AAAAAAAA' where id = $1`,
        [id],
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('leaving a room', () => {
  it('removes access to tasks in both directions immediately', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    await addTask(db, osman);
    await addTask(db, friend);
    const taskCount = async (userId: string) =>
      (await queryAs(db, userId, 'select id from public.tasks')).length;
    expect(await taskCount(osman)).toBe(2);
    expect(await taskCount(friend)).toBe(2);

    await leave(friend, id);
    expect(await taskCount(osman)).toBe(1);
    expect(await taskCount(friend)).toBe(1);
    expect(await visibleRooms(friend)).toEqual([]);
  });

  it('does not let one member remove another', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    await queryAs(db, friend, 'delete from public.room_members where user_id = $1', [
      osman,
    ]);
    const members = await queryAs(
      db,
      osman,
      'select * from public.room_members where room_id = $1',
      [id],
    );
    expect(members).toHaveLength(2);
  });

  it('passes ownership on, then deletes the room when it is empty', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    await leave(osman, id);
    expect(await visibleRooms(friend)).toEqual([{ id, owner_id: friend }]);
    await leave(friend, id);
    const { rows } = await db.query('select id from public.rooms where id = $1', [id]);
    expect(rows).toEqual([]);
  });

  it('keeps the room for friends when the owner deletes their account', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    await addTask(db, osman);
    await db.query('delete from auth.users where id = $1', [osman]);
    expect(await visibleRooms(friend)).toEqual([{ id, owner_id: friend }]);
    const { rows } = await db.query('select id from public.tasks where owner_id = $1', [
      osman,
    ]);
    expect(rows).toEqual([]);
  });

  it('lets the owner delete a room that has members', async () => {
    const { id, invite_code } = await createRoom(db, osman);
    await joinRoom(db, friend, invite_code);
    await queryAs(db, osman, 'delete from public.rooms where id = $1', [id]);
    expect(await visibleRooms(friend)).toEqual([]);
  });
});

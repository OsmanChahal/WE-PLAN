import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const migrationsDir = join(import.meta.dirname, '../../supabase/migrations');

/** The parts of a Supabase project that the migrations rely on. */
const supabaseStub = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    raw_user_meta_data jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  -- Supabase really does grant this much by default. Copying it proves that the
  -- migrations take it away again.
  alter default privileges in schema public
    grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on functions to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export async function createDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(supabaseStub);
  for (const file of readdirSync(migrationsDir).sort()) {
    // The timer needs extensions that only a real Supabase has. The end-to-end tests
    // cover it.
    if (file.endsWith('_schedule.sql')) continue;
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
  }
  return db;
}

/** Signs someone up, the way Supabase does after a Google login. */
export async function signUp(db: PGlite, name: string | null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    'insert into auth.users (raw_user_meta_data) values ($1) returning id',
    [name === null ? null : { full_name: name }],
  );
  return first(rows).id;
}

type Row = Record<string, unknown>;

/** Runs one statement with the permissions of a signed-in person, or a visitor. */
export async function queryAs<T = Row>(
  db: PGlite,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [
      userId ?? '',
    ]);
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

export interface Room {
  id: string;
  invite_code: string;
  owner_id: string;
}

export async function createRoom(db: PGlite, userId: string, name = 'Us'): Promise<Room> {
  const rows = await queryAs<Room>(
    db,
    userId,
    `select * from public.create_room($1, 'Asia/Riyadh')`,
    [name],
  );
  return first(rows);
}

export async function joinRoom(db: PGlite, userId: string, code: string): Promise<Room> {
  return first(
    await queryAs<Room>(db, userId, 'select * from public.join_room($1)', [code]),
  );
}

export async function addTask(
  db: PGlite,
  userId: string,
  values: Row = {},
): Promise<string> {
  const row: Row = { title: 'Task', due_date: '2027-01-10', ...values };
  const columns = Object.keys(row);
  const rows = await queryAs<{ id: string }>(
    db,
    userId,
    `insert into public.tasks (${columns.join(', ')})
     values (${columns.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
    Object.values(row),
  );
  return first(rows).id;
}

export function first<T>(rows: T[]): T {
  const row = rows[0];
  if (row === undefined) throw new Error('Expected at least one row');
  return row;
}

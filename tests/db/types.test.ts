import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createDatabase } from './setup';

it('database.types.ts lists the same tables and columns as the database', async () => {
  const source = readFileSync(
    join(import.meta.dirname, '../../src/lib/database.types.ts'),
    'utf8',
  );
  const declared = Object.fromEntries(
    [...source.matchAll(/(\w+): \{\s+Row: \{([^}]*)\}/g)].map(([, table, body]) => [
      table,
      [...(body ?? '').matchAll(/^\s*(\w+): /gm)].map(([, column]) => column).sort(),
    ]),
  );

  const db = await createDatabase();
  const { rows } = await db.query<{ table_name: string; columns: string[] }>(
    `select table_name::text, array_agg(column_name::text) as columns
     from information_schema.columns where table_schema = 'public' group by table_name`,
  );
  const actual = Object.fromEntries(
    rows.map(({ table_name, columns }) => [table_name, columns.sort()]),
  );
  expect(declared).toEqual(actual);
});

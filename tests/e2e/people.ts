import { randomUUID } from 'node:crypto';
import { test as base, expect, type Browser, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/lib/database.types';

export interface Person {
  id: string;
  name: string;
  page: Page;
  /** Talks to the database with this person's own permissions. */
  api: SupabaseClient<Database>;
}

interface Options {
  onboarded?: boolean;
  language?: 'en' | 'ar';
  gender?: 'male' | 'female';
  path?: string;
}

const setting = (name: string) => {
  const value = process.env[`LOCAL_${name}`];
  if (!value) throw new Error(`Missing LOCAL_${name}`);
  return value;
};

/**
 * Creates an account and opens the app signed in. Google's own page cannot be tested
 * here, so the sign-in it would give is placed in the browser instead.
 */
async function signIn(browser: Browser, name: string, options: Options): Promise<Person> {
  const { onboarded = true, language = 'en', gender = 'male', path = '' } = options;
  const memory = { auth: { persistSession: false } };
  const admin = createClient(setting('API_URL'), setting('SECRET_KEY'), memory);
  const api = createClient<Database>(
    setting('API_URL'),
    setting('PUBLISHABLE_KEY'),
    memory,
  );
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (created.error) throw created.error;
  const { data, error } = await api.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const { id } = data.user;
  if (onboarded) {
    await api
      .from('user_settings')
      .update({
        gender,
        language,
        timezone: 'Asia/Riyadh',
        onboarded_at: new Date().toISOString(),
      })
      .eq('user_id', id)
      .throwOnError();
  }

  const context = await browser.newContext();
  await context.addInitScript(
    ([session, startLanguage]) => {
      if (localStorage.getItem('test-ready')) return;
      localStorage.setItem('test-ready', 'yes');
      localStorage.setItem('sb-127-auth-token', session);
      localStorage.setItem('we-plan:language', startLanguage);
      localStorage.setItem('we-plan:hide-setup', 'install');
    },
    [JSON.stringify(data.session), language] as const,
  );
  const page = await context.newPage();
  page.on('pageerror', (problem) => {
    throw problem;
  });
  await page.goto(path);
  return { id, name, page, api };
}

export const test = base.extend<{
  person: (name: string, options?: Options) => Promise<Person>;
}>({
  person: async ({ browser }, use) => {
    const people: Person[] = [];
    await use(async (name, options = {}) => {
      const person = await signIn(browser, name, options);
      people.push(person);
      return person;
    });
    await Promise.all(people.map(({ page }) => page.context().close()));
  },
});

/** Puts people in one room without using the screens. */
export async function shareRoom(owner: Person, ...others: Person[]): Promise<string> {
  const { data } = await owner.api
    .rpc('create_room', { room_name: 'The two of us', room_timezone: 'Asia/Riyadh' })
    .throwOnError();
  for (const other of others) {
    await other.api.rpc('join_room', { code: data.invite_code }).throwOnError();
  }
  return data.id;
}

/** Today in Riyadh, where the tests take place. */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());

export { expect };

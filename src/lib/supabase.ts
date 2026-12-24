import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. See .env.example.',
  );
}

export const supabase = createClient<Database>(url, publishableKey, {
  auth: { flowType: 'pkce' },
  // The app already tries again, and shows a "Try again" button after that.
  db: { retry: false },
});

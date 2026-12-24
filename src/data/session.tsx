import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { forgetThisPhone } from '../lib/push';
import { supabase } from '../lib/supabase';

/** undefined while the saved sign-in is being read, null when signed out. */
const SessionContext = createContext<Session | null | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // An old sign-in cannot be renewed without a connection. It is still there, so
      // keep waiting instead of asking the person to sign in again.
      if (event === 'INITIAL_SESSION' && !next && hasSavedSession()) return;
      setSession(next);
      // Never show the previous person's data to the next one.
      if (event === 'SIGNED_OUT') queryClient.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return <SessionContext value={session}>{children}</SessionContext>;
}

function hasSavedSession(): boolean {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
  } catch {
    return false;
  }
}

export function useSession(): Session | null | undefined {
  return use(SessionContext);
}

/** For screens that are only reachable after signing in. */
export function useUserId(): string {
  const session = use(SessionContext);
  if (!session) throw new Error('Not signed in');
  return session.user.id;
}

export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
      // Lets people with several Google accounts choose.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  await forgetThisPhone();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_account');
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
}

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useUserId } from './session';

/** What to reload when a table changes on any phone. */
const affected = {
  tasks: ['tasks', 'summary', 'workouts'],
  reactions: ['tasks'],
  rooms: ['rooms'],
  room_members: ['rooms', 'tasks', 'summary'],
  profiles: ['me', 'rooms', 'tasks', 'summary'],
} as const;

/** Keeps every open screen up to date with changes made by friends. */
export function useLiveUpdates(): void {
  const queryClient = useQueryClient();
  const userId = useUserId();

  useEffect(() => {
    const waiting = new Set<string>();
    let timer: number | undefined;
    // Several changes at once, such as a new workout plan, cause a single reload.
    const reload = (keys: readonly string[]) => {
      keys.forEach((key) => waiting.add(key));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        for (const key of waiting) {
          void queryClient.invalidateQueries({ queryKey: [key] });
        }
        waiting.clear();
      }, 150);
    };

    const channel = supabase.channel(`live-${userId}`);
    for (const [table, keys] of Object.entries(affected)) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () =>
        reload(keys),
      );
    }
    let connectedBefore = false;
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      // Changes may have been missed while the connection was down.
      if (connectedBefore) void queryClient.invalidateQueries();
      connectedBefore = true;
    });

    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient, userId]);
}

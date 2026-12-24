import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { Database } from '../lib/database.types';
import { supabase } from '../lib/supabase';
import { useUserId } from './session';

type Tables = Database['public']['Tables'];
export type Profile = Pick<
  Tables['profiles']['Row'],
  'id' | 'display_name' | 'avatar_url'
>;
export type Settings = Tables['user_settings']['Row'];
export type Preferences = Tables['notification_preferences']['Row'];
export type Gender = NonNullable<Settings['gender']>;

export const meQuery = (userId: string) =>
  queryOptions({
    queryKey: ['me', userId],
    queryFn: async () => {
      const [profile, settings] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, avatar_url')
          .eq('id', userId)
          .single()
          .throwOnError(),
        supabase
          .from('user_settings')
          .select('*')
          .eq('user_id', userId)
          .single()
          .throwOnError(),
      ]);
      return { profile: profile.data as Profile, settings: settings.data as Settings };
    },
  });

export function useMe() {
  return useQuery(meQuery(useUserId()));
}

export function useUpdateMe() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: {
      display_name?: string;
      settings?: Partial<
        Pick<Settings, 'gender' | 'language' | 'timezone' | 'onboarded_at'>
      >;
    }) => {
      if (change.display_name !== undefined) {
        await supabase
          .from('profiles')
          .update({ display_name: change.display_name.trim() })
          .eq('id', userId)
          .throwOnError();
      }
      if (change.settings) {
        await supabase
          .from('user_settings')
          .update(change.settings)
          .eq('user_id', userId)
          .throwOnError();
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me'] }),
        queryClient.invalidateQueries({ queryKey: ['rooms'] }),
      ]),
  });
}

export function usePreferences() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['preferences', userId],
    queryFn: async () => {
      const { data } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .single()
        .throwOnError();
      return data as Preferences;
    },
  });
}

export type PreferenceKey =
  'daily_summary' | 'weekly_summary' | 'reminders' | 'reactions';

export function useUpdatePreference() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const queryKey = ['preferences', userId];
  return useMutation({
    mutationFn: async (change: Partial<Record<PreferenceKey, boolean>>) => {
      await supabase
        .from('notification_preferences')
        .update(change)
        .eq('user_id', userId)
        .throwOnError();
    },
    onMutate: (change) => {
      const before = queryClient.getQueryData<Preferences>(queryKey);
      if (before) queryClient.setQueryData(queryKey, { ...before, ...change });
      return { before };
    },
    onError: (_error, _change, context) =>
      queryClient.setQueryData(queryKey, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}

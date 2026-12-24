import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Database } from '../lib/database.types';
import type { IsoDate } from '../lib/dates';
import { supabase } from '../lib/supabase';
import type { Profile } from './profile';
import { useUserId } from './session';

type Functions = Database['public']['Functions'];
export type RoomRow = Database['public']['Tables']['rooms']['Row'];
export type Room = RoomRow & { members: Profile[] };
export type MemberSummary = Functions['room_summary']['Returns'][number];

export type RoomSettings = Pick<
  RoomRow,
  | 'name'
  | 'timezone'
  | 'daily_enabled'
  | 'daily_time'
  | 'weekly_enabled'
  | 'weekly_day'
  | 'weekly_time'
>;

export function useRooms() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['rooms', userId],
    queryFn: async (): Promise<Room[]> => {
      const { data } = await supabase
        .from('rooms')
        .select('*, room_members(joined_at, profiles(id, display_name, avatar_url))')
        .order('created_at')
        .order('joined_at', { referencedTable: 'room_members' })
        .throwOnError();
      return data.map(({ room_members, ...room }) => ({
        ...room,
        members: room_members.map((member) => member.profiles),
      }));
    },
  });
}

/** Everyone who shares at least one room with me, once each. */
export function useFriends(): Profile[] {
  const userId = useUserId();
  const { data } = useRooms();
  const friends = new Map<string, Profile>();
  for (const member of data?.flatMap((room) => room.members) ?? []) {
    if (member.id !== userId) friends.set(member.id, member);
  }
  return [...friends.values()];
}

export function useRoomSummary(roomId: string, from: IsoDate, to: IsoDate) {
  return useQuery({
    queryKey: ['summary', roomId, from, to],
    queryFn: async () => {
      const { data } = await supabase
        .rpc('room_summary', { target_room: roomId, from_date: from, to_date: to })
        .throwOnError();
      return data as MemberSummary[];
    },
  });
}

/**
 * Joining or leaving changes whose tasks are visible, so everything is reloaded.
 * `wait` finishes only once the new list has arrived, so the next page can show it.
 */
function useRoomMutation<Input, Output>(
  action: (input: Input) => Promise<Output>,
  wait = true,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: async () => {
      const reloaded = queryClient.invalidateQueries();
      if (wait) await reloaded;
    },
  });
}

export const useCreateRoom = () =>
  useRoomMutation(async ({ name, timezone, ...summaries }: RoomSettings) => {
    const { data } = await supabase
      .rpc('create_room', { room_name: name, room_timezone: timezone, ...summaries })
      .throwOnError();
    return data as RoomRow;
  });

export const useJoinRoom = () =>
  useRoomMutation(async (code: string) => {
    const { data } = await supabase.rpc('join_room', { code }).throwOnError();
    return data as RoomRow;
  });

export const useUpdateRoom = (roomId: string) =>
  useRoomMutation(async (settings: RoomSettings) => {
    await supabase
      .from('rooms')
      .update({ ...settings, name: settings.name.trim() })
      .eq('id', roomId)
      .throwOnError();
  });

export const useResetInviteCode = (roomId: string) =>
  useRoomMutation(async () => {
    await supabase.rpc('reset_invite_code', { target_room: roomId }).throwOnError();
  });

export function useLeaveRoom(roomId: string) {
  const userId = useUserId();
  return useRoomMutation(async () => {
    await supabase
      .from('room_members')
      .delete()
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .throwOnError();
  }, false);
}

export const useDeleteRoom = (roomId: string) =>
  useRoomMutation(async () => {
    await supabase.from('rooms').delete().eq('id', roomId).throwOnError();
  }, false);

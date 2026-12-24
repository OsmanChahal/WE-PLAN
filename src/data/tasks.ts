import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { Database } from '../lib/database.types';
import type { IsoDate } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { useUserId } from './session';

type Tables = Database['public']['Tables'];
export type TaskRow = Tables['tasks']['Row'];
export type Reaction = Pick<Tables['reactions']['Row'], 'user_id' | 'emoji'>;
export type Task = TaskRow & { reactions: Reaction[] };
export type TaskStatus = TaskRow['status'];
export type TaskColor = TaskRow['color'];

export const taskColors: TaskColor[] = ['blue', 'red', 'yellow', 'green', 'pink'];
export const reactionEmojis: Reaction['emoji'][] = ['👍', '🔥', '💪', '👏', '❤️'];

const columns = '*, reactions(user_id, emoji)';

export type TaskInput = Pick<
  TaskRow,
  | 'title'
  | 'description'
  | 'emoji'
  | 'color'
  | 'due_date'
  | 'due_time'
  | 'remind_before'
  | 'is_private'
>;
export type TaskChange = Partial<TaskInput & Pick<TaskRow, 'status' | 'progress'>>;

export function useTasks(ownerId: string, from: IsoDate, to: IsoDate = from) {
  return useQuery({
    queryKey: ['tasks', 'range', ownerId, from, to],
    queryFn: async () => {
      const { data } = await supabase
        .from('tasks')
        .select(columns)
        .eq('owner_id', ownerId)
        .gte('due_date', from)
        .lte('due_date', to)
        .order('due_date')
        .order('due_time', { nullsFirst: true })
        .order('created_at')
        .throwOnError();
      return data as Task[];
    },
  });
}

export interface TaskSearch {
  text: string;
  status: TaskStatus | null;
}

export function useTaskSearch({ text, status }: TaskSearch) {
  const userId = useUserId();
  const words = text.trim();
  return useQuery({
    queryKey: ['tasks', 'search', userId, words, status],
    queryFn: async () => {
      let query = supabase.from('tasks').select(columns).eq('owner_id', userId);
      if (status) query = query.eq('status', status);
      // % and _ are wildcards in the database, so they are escaped.
      if (words) query = query.ilike('title', `%${words.replace(/[\\%_]/g, '\\$&')}%`);
      const { data } = await query
        .order('due_date', { ascending: false })
        .order('due_time', { nullsFirst: true })
        .limit(100)
        .throwOnError();
      return data as Task[];
    },
    // Keeps the old results on screen while typing.
    placeholderData: keepPreviousData,
  });
}

function useRefreshTasks() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['tasks', 'summary', 'workouts'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}

export function useCreateTask() {
  const refresh = useRefreshTasks();
  return useMutation({
    mutationFn: async (input: TaskInput) => {
      await supabase
        .from('tasks')
        .insert({ ...input, title: input.title.trim() })
        .throwOnError();
    },
    onSuccess: refresh,
  });
}

/** What the database will make of a change, to show it before the answer arrives. */
export function applyChange<T extends TaskRow>(task: T, change: TaskChange): T {
  const next = { ...task, ...change };
  if (change.status && change.status !== task.status) {
    if (next.status === 'todo') next.progress = 0;
    else if (next.status === 'done') next.progress = 100;
    else if (next.progress === 100) next.progress = 50;
  } else if (change.progress !== undefined) {
    if (next.progress === 100) next.status = 'done';
    else if (next.progress > 0) next.status = 'progress';
    else if (next.status === 'done') next.status = 'todo';
  }
  return next;
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  const refresh = useRefreshTasks();
  return useMutation({
    mutationFn: async ({ id, change }: { id: string; change: TaskChange }) => {
      await supabase.from('tasks').update(change).eq('id', id).throwOnError();
    },
    onMutate: async ({ id, change }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] });
      const before = queryClient.getQueriesData<Task[]>({ queryKey: ['tasks'] });
      queryClient.setQueriesData<Task[]>({ queryKey: ['tasks'] }, (tasks) =>
        tasks?.map((task) => (task.id === id ? applyChange(task, change) : task)),
      );
      return { before };
    },
    onError: (_error, _input, context) =>
      context?.before.forEach(([key, tasks]) => queryClient.setQueryData(key, tasks)),
    onSettled: refresh,
  });
}

export function useDeleteTask() {
  const refresh = useRefreshTasks();
  return useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('tasks').delete().eq('id', id).throwOnError();
    },
    onSuccess: refresh,
  });
}

/** Sends a reaction to a friend's task, or takes it back with null. */
export function useReact() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      taskId,
      emoji,
    }: {
      taskId: string;
      emoji: Reaction['emoji'] | null;
    }) => {
      if (emoji) {
        await supabase
          .from('reactions')
          .upsert({ task_id: taskId, user_id: userId, emoji })
          .throwOnError();
      } else {
        await supabase
          .from('reactions')
          .delete()
          .eq('task_id', taskId)
          .eq('user_id', userId)
          .throwOnError();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  });
}

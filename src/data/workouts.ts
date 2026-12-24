import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlannedSession } from '../features/workout/generator';
import type { FitnessAnswers } from '../features/workout/library';
import type { Database } from '../lib/database.types';
import type { IsoDate } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { useUserId } from './session';

type Tables = Database['public']['Tables'];
export type SessionRow = Tables['workout_sessions']['Row'];
export type ExerciseRow = Tables['workout_exercises']['Row'];
type LinkedTask = Pick<Tables['tasks']['Row'], 'status' | 'due_date' | 'due_time'> | null;
export type Session = SessionRow & { tasks: LinkedTask };
export type FullSession = Session & { workout_exercises: ExerciseRow[] };

/** The linked task decides, because it can also be ticked off in the day view. */
export function isFinished(session: Session): boolean {
  return session.tasks ? session.tasks.status === 'done' : session.completed_at !== null;
}

/** The task may have been moved to another day. */
export function sessionDate(session: Session): IsoDate {
  return session.tasks?.due_date ?? session.session_date;
}

export function useFitnessAnswers() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['workouts', 'answers', userId],
    queryFn: async () => {
      const { data } = await supabase
        .from('fitness_profiles')
        .select('*')
        .maybeSingle()
        .throwOnError();
      return data as FitnessAnswers | null;
    },
  });
}

export function useActivePlan() {
  const userId = useUserId();
  return useQuery({
    queryKey: ['workouts', 'plan', userId],
    queryFn: async () => {
      const { data } = await supabase
        .from('workout_plans')
        .select('*, workout_sessions(*, tasks(status, due_date, due_time))')
        .eq('is_active', true)
        .maybeSingle()
        .throwOnError();
      if (!data) return null;
      const sessions = data.workout_sessions as Session[];
      return {
        ...data,
        sessions: sessions.sort((a, b) => sessionDate(a).localeCompare(sessionDate(b))),
      };
    },
  });
}

export function useWorkoutSession(id: string) {
  return useQuery({
    queryKey: ['workouts', 'session', id],
    queryFn: async () => {
      const { data } = await supabase
        .from('workout_sessions')
        .select('*, tasks(status, due_date, due_time), workout_exercises(*)')
        .eq('id', id)
        .order('position', { referencedTable: 'workout_exercises' })
        .maybeSingle()
        .throwOnError();
      return data as FullSession | null;
    },
  });
}

/** The workout behind a task, so its card can open it. */
export function useSessionForTask(taskId: string | null): string | undefined {
  const { data } = useQuery({
    queryKey: ['workouts', 'for-task', taskId],
    enabled: taskId !== null,
    queryFn: async () => {
      const { data: session } = await supabase
        .from('workout_sessions')
        .select('id')
        .eq('task_id', taskId ?? '')
        .maybeSingle()
        .throwOnError();
      return session;
    },
  });
  return data?.id;
}

export function useCreatePlan() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      answers,
      sessions,
      titles,
      startsOn,
      endsOn,
    }: {
      answers: FitnessAnswers;
      sessions: PlannedSession[];
      /** The task name for each focus, in the person's language. */
      titles: Record<PlannedSession['focus'], string>;
      startsOn: IsoDate;
      endsOn: IsoDate;
    }) => {
      await supabase
        .from('fitness_profiles')
        .upsert({ ...answers, user_id: userId })
        .throwOnError();
      await supabase
        .rpc('create_workout_plan', {
          plan: {
            goals: answers.goals,
            location: answers.location,
            level: answers.level,
            starts_on: startsOn,
            ends_on: endsOn,
            sessions: sessions.map((session) => ({
              ...session,
              time: answers.preferred_time,
              title: titles[session.focus],
            })),
          },
        })
        .throwOnError();
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useSaveSets() {
  return useMutation({
    mutationFn: async ({ id, setsDone }: { id: string; setsDone: number }) => {
      await supabase
        .from('workout_exercises')
        .update({ sets_done: setsDone })
        .eq('id', id)
        .throwOnError();
    },
    retry: 3,
  });
}

export function useFinishSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await supabase
        .rpc('complete_workout_session', { target_session: id })
        .throwOnError();
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

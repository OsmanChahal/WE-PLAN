/**
 * Types that match supabase/migrations. tests/db/types.test.ts fails if a table's
 * columns here differ from the database.
 */
export type Database = {
  public: {
    Tables: {
      fitness_profiles: {
        Row: {
          user_id: string;
          goals: ('abs' | 'fitness' | 'strength' | 'fat_loss' | 'flexibility')[];
          location: 'home' | 'gym';
          equipment: ('mat' | 'dumbbells' | 'bands' | 'pull_up_bar' | 'bench')[];
          level: 'beginner' | 'intermediate' | 'advanced';
          training_days: number[];
          session_minutes: number;
          preferred_time: string;
          injuries: ('back' | 'knee' | 'shoulder' | 'wrist' | 'neck' | 'ankle')[];
          updated_at: string;
        };
        Insert: {
          user_id?: string;
          goals: ('abs' | 'fitness' | 'strength' | 'fat_loss' | 'flexibility')[];
          location: 'home' | 'gym';
          equipment?: ('mat' | 'dumbbells' | 'bands' | 'pull_up_bar' | 'bench')[];
          level: 'beginner' | 'intermediate' | 'advanced';
          training_days: number[];
          session_minutes: number;
          preferred_time: string;
          injuries?: ('back' | 'knee' | 'shoulder' | 'wrist' | 'neck' | 'ankle')[];
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['fitness_profiles']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'fitness_profiles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_log: {
        Row: {
          id: number;
          user_id: string;
          kind: 'daily_summary' | 'weekly_summary' | 'reminder' | 'reaction';
          reference_id: string;
          for_date: string;
          created_at: string;
        };
        Insert: {
          id?: never;
          user_id: string;
          kind: 'daily_summary' | 'weekly_summary' | 'reminder' | 'reaction';
          reference_id: string;
          for_date: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['notification_log']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'notification_log_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_preferences: {
        Row: {
          user_id: string;
          daily_summary: boolean;
          weekly_summary: boolean;
          reminders: boolean;
          reactions: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          daily_summary?: boolean;
          weekly_summary?: boolean;
          reminders?: boolean;
          reactions?: boolean;
          updated_at?: string;
        };
        Update: Partial<
          Database['public']['Tables']['notification_preferences']['Insert']
        >;
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string | null;
          tasks_hidden_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar_url?: string | null;
          tasks_hidden_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'auth.users';
            referencedColumns: ['id'];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['push_subscriptions']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reactions: {
        Row: {
          task_id: string;
          user_id: string;
          emoji: '👍' | '🔥' | '💪' | '👏' | '❤️';
          created_at: string;
        };
        Insert: {
          task_id: string;
          user_id?: string;
          emoji: '👍' | '🔥' | '💪' | '👏' | '❤️';
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['reactions']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'reactions_task_id_fkey';
            columns: ['task_id'];
            isOneToOne: false;
            referencedRelation: 'tasks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      room_members: {
        Row: {
          room_id: string;
          user_id: string;
          joined_at: string;
        };
        Insert: {
          room_id: string;
          user_id: string;
          joined_at?: string;
        };
        Update: Partial<Database['public']['Tables']['room_members']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'room_members_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'room_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      rooms: {
        Row: {
          id: string;
          name: string;
          invite_code: string;
          owner_id: string;
          timezone: string;
          daily_enabled: boolean;
          daily_time: string;
          weekly_enabled: boolean;
          weekly_day: number;
          weekly_time: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          invite_code: string;
          owner_id: string;
          timezone: string;
          daily_enabled?: boolean;
          daily_time?: string;
          weekly_enabled?: boolean;
          weekly_day?: number;
          weekly_time?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['rooms']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'rooms_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      task_series: {
        Row: {
          id: string;
          owner_id: string;
          title: string;
          description: string;
          emoji: string | null;
          color: 'blue' | 'red' | 'yellow' | 'green' | 'pink';
          due_time: string | null;
          remind_before: number | null;
          is_private: boolean;
          weekdays: number[];
          starts_on: string;
          ends_on: string | null;
          created_until: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          title: string;
          description?: string;
          emoji?: string | null;
          color?: 'blue' | 'red' | 'yellow' | 'green' | 'pink';
          due_time?: string | null;
          remind_before?: number | null;
          is_private?: boolean;
          weekdays: number[];
          starts_on: string;
          ends_on?: string | null;
          created_until: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['task_series']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'task_series_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tasks: {
        Row: {
          id: string;
          owner_id: string;
          kind: 'task' | 'workout';
          title: string;
          description: string;
          emoji: string | null;
          color: 'blue' | 'red' | 'yellow' | 'green' | 'pink';
          due_date: string;
          due_time: string | null;
          remind_before: number | null;
          status: 'todo' | 'progress' | 'done';
          progress: number;
          is_private: boolean;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
          series_id: string | null;
          series_date: string | null;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          kind?: 'task' | 'workout';
          title: string;
          description?: string;
          emoji?: string | null;
          color?: 'blue' | 'red' | 'yellow' | 'green' | 'pink';
          due_date: string;
          due_time?: string | null;
          remind_before?: number | null;
          status?: 'todo' | 'progress' | 'done';
          progress?: number;
          is_private?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
          series_id?: string | null;
          series_date?: string | null;
        };
        Update: Partial<Database['public']['Tables']['tasks']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'tasks_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tasks_series_fkey';
            columns: ['series_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'task_series';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
      user_settings: {
        Row: {
          user_id: string;
          gender: 'male' | 'female' | null;
          language: 'en' | 'ar';
          timezone: string;
          onboarded_at: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          gender?: 'male' | 'female' | null;
          language?: 'en' | 'ar';
          timezone?: string;
          onboarded_at?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['user_settings']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'user_settings_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_exercises: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          position: number;
          exercise_key: string;
          sets: number;
          reps: number | null;
          seconds: number | null;
          rest_seconds: number;
          sets_done: number;
          weight_kg: number | null;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id?: string;
          position: number;
          exercise_key: string;
          sets: number;
          reps?: number | null;
          seconds?: number | null;
          rest_seconds?: number;
          sets_done?: number;
          weight_kg?: number | null;
        };
        Update: Partial<Database['public']['Tables']['workout_exercises']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'workout_exercises_session_id_user_id_fkey';
            columns: ['session_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'workout_sessions';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'workout_exercises_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_plans: {
        Row: {
          id: string;
          user_id: string;
          goals: string[];
          location: 'home' | 'gym';
          level: 'beginner' | 'intermediate' | 'advanced';
          starts_on: string;
          ends_on: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          goals: string[];
          location: 'home' | 'gym';
          level: 'beginner' | 'intermediate' | 'advanced';
          starts_on: string;
          ends_on: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['workout_plans']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'workout_plans_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_sessions: {
        Row: {
          id: string;
          plan_id: string;
          user_id: string;
          task_id: string | null;
          session_date: string;
          focus: 'abs' | 'full_body' | 'upper' | 'lower' | 'cardio' | 'mobility';
          estimated_minutes: number;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          plan_id: string;
          user_id?: string;
          task_id?: string | null;
          session_date: string;
          focus: 'abs' | 'full_body' | 'upper' | 'lower' | 'cardio' | 'mobility';
          estimated_minutes: number;
          completed_at?: string | null;
        };
        Update: Partial<Database['public']['Tables']['workout_sessions']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'workout_sessions_plan_id_user_id_fkey';
            columns: ['plan_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'workout_plans';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'workout_sessions_task_id_user_id_fkey';
            columns: ['task_id', 'user_id'];
            isOneToOne: true;
            referencedRelation: 'tasks';
            referencedColumns: ['id', 'owner_id'];
          },
          {
            foreignKeyName: 'workout_sessions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      create_room: {
        Args: {
          room_name: string;
          room_timezone: string;
          daily_enabled?: boolean;
          daily_time?: string;
          weekly_enabled?: boolean;
          weekly_day?: number;
          weekly_time?: string;
        };
        Returns: Database['public']['Tables']['rooms']['Row'];
      };
      join_room: {
        Args: { code: string };
        Returns: Database['public']['Tables']['rooms']['Row'];
      };
      reset_invite_code: { Args: { target_room: string }; Returns: string };
      room_summary: {
        Args: { target_room: string; from_date: string; to_date: string };
        Returns: {
          user_id: string;
          display_name: string;
          avatar_url: string | null;
          done: number;
          total: number;
          percent: number;
          workouts_done: number;
          workouts_total: number;
        }[];
      };
      create_workout_plan: { Args: { plan: object }; Returns: string };
      complete_workout_session: { Args: { target_session: string }; Returns: undefined };
      delete_account: { Args: Record<never, never>; Returns: undefined };
      get_push_public_key: { Args: Record<never, never>; Returns: string | null };
      save_task_series: { Args: { rule: object; from_task?: string }; Returns: string };
      end_task_series: {
        Args: { from_task: string; keep_this: boolean };
        Returns: undefined;
      };
      save_push_subscription: {
        Args: { endpoint: string; p256dh: string; auth_key: string };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

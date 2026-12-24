/** Turns a due notification into the text shown on the phone. */

export interface MemberSummary {
  me: boolean;
  name: string;
  done: number;
  total: number;
  percent: number;
  workouts_done: number;
  workouts_total: number;
}

export type DueNotification = {
  for_date: string;
  language: 'en' | 'ar';
  members: MemberSummary[] | null;
} & (
  | {
      kind: 'daily_summary' | 'weekly_summary';
      payload: { room_id: string; room: string };
    }
  | {
      kind: 'reminder';
      payload: {
        title: string;
        emoji: string | null;
        time: string;
        workout: boolean;
        date: string;
      };
    }
  | {
      kind: 'reaction';
      payload: { name: string; emoji: string; title: string; date: string };
    }
);

export interface PushMessage {
  title: string;
  body: string;
  /** Where a tap opens, inside the app. */
  path: string;
  /** A newer notification with the same tag replaces the older one. */
  tag: string;
  lang: 'en' | 'ar';
  dir: 'ltr' | 'rtl';
}

const text = {
  en: {
    daily: (room: string) => `Today in ${room}`,
    weekly: (room: string) => `This week in ${room}`,
    you: 'You',
    tasks: (m: MemberSummary) => `${m.done} of ${m.total} done (${m.percent}%)`,
    none: 'no tasks',
    workouts: (m: MemberSummary) => `workouts ${m.workouts_done}/${m.workouts_total}`,
    reminder: (time: string) => `Starts at ${time}`,
    workout: (time: string) => `Your workout starts at ${time}`,
    reaction: (name: string, emoji: string) => `${name} reacted ${emoji}`,
  },
  ar: {
    daily: (room: string) => `ملخص اليوم في ${room}`,
    weekly: (room: string) => `ملخص الأسبوع في ${room}`,
    you: 'أنت',
    tasks: (m: MemberSummary) => `أُنجز ${m.done} من ${m.total} (${m.percent}%)`,
    none: 'لا توجد مهام',
    workouts: (m: MemberSummary) => `التمارين ${m.workouts_done}/${m.workouts_total}`,
    reminder: (time: string) => `تبدأ الساعة ${time}`,
    workout: (time: string) => `يبدأ تمرينك الساعة ${time}`,
    reaction: (name: string, emoji: string) => `تفاعل ${name} ${emoji}`,
  },
};

export function buildMessage(due: DueNotification): PushMessage {
  const t = text[due.language];
  const base = {
    lang: due.language,
    dir: due.language === 'ar' ? ('rtl' as const) : ('ltr' as const),
  };

  if (due.kind === 'reminder') {
    const { title, emoji, time, workout, date } = due.payload;
    return {
      ...base,
      title: emoji ? `${title} ${emoji}` : title,
      body: workout ? t.workout(time) : t.reminder(time),
      path: `/day/${date}`,
      tag: `reminder-${date}-${time}-${title}`,
    };
  }
  if (due.kind === 'reaction') {
    const { name, emoji, title, date } = due.payload;
    return {
      ...base,
      title: t.reaction(name, emoji),
      body: title,
      path: `/day/${date}`,
      tag: `reaction-${date}-${title}`,
    };
  }

  const { room, room_id } = due.payload;
  // Friends first, since their progress is the news.
  const members = [...(due.members ?? [])].sort((a, b) => Number(a.me) - Number(b.me));
  const lines = members.map((member) => {
    const parts = [member.total > 0 ? t.tasks(member) : t.none];
    if (member.workouts_total > 0) parts.push(t.workouts(member));
    return `${member.me ? t.you : member.name}: ${parts.join(' · ')}`;
  });
  const shown = lines.length > 6 ? [...lines.slice(0, 5), '…'] : lines;
  return {
    ...base,
    title: due.kind === 'daily_summary' ? t.daily(room) : t.weekly(room),
    body: shown.join('\n'),
    path: `/rooms/${room_id}`,
    tag: `${due.kind}-${room_id}`,
  };
}

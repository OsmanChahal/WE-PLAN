import { expect, it } from 'vitest';
import {
  buildMessage,
  type DueNotification,
} from '../../supabase/functions/notify/messages.ts';

const summary = (language: 'en' | 'ar'): DueNotification => ({
  kind: 'daily_summary',
  for_date: '2027-01-10',
  language,
  payload: { room_id: 'room-1', room: 'Us' },
  members: [
    {
      me: true,
      name: 'Osman',
      done: 2,
      total: 4,
      percent: 50,
      workouts_done: 0,
      workouts_total: 0,
    },
    {
      me: false,
      name: 'Sami',
      done: 3,
      total: 4,
      percent: 75,
      workouts_done: 1,
      workouts_total: 1,
    },
  ],
});

it('puts friends first in the summary and opens the room', () => {
  expect(buildMessage(summary('en'))).toMatchObject({
    title: 'Today in Us',
    body: 'Sami: 3 of 4 done (75%) · workouts 1/1\nYou: 2 of 4 done (50%)',
    path: '/rooms/room-1',
    dir: 'ltr',
  });
});

it('writes Arabic summaries from right to left', () => {
  const message = buildMessage(summary('ar'));
  expect(message.dir).toBe('rtl');
  expect(message.title).toBe('ملخص اليوم في Us');
  expect(message.body).toContain('أنت: أُنجز 2 من 4 (50%)');
});

it('tells workouts and tasks apart in reminders', () => {
  const reminder = (workout: boolean) =>
    buildMessage({
      kind: 'reminder',
      for_date: '2027-01-10',
      language: 'en',
      members: null,
      payload: {
        title: 'Abs',
        emoji: '💪',
        time: '18:00',
        workout,
        date: '2027-01-10',
      },
    });
  expect(reminder(true)).toMatchObject({
    title: 'Abs 💪',
    body: 'Your workout starts at 18:00',
    path: '/day/2027-01-10',
  });
  expect(reminder(false).body).toBe('Starts at 18:00');
});

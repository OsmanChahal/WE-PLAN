import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Loaded, useFeedback } from '../../src/components/feedback';
import { applyChange, hasCome, type Repeat, type Task } from '../../src/data/tasks';
import { currentTask } from '../../src/features/day/DayPage';
import { greetingKey } from '../../src/features/home/HomePage';
import { RoomForm } from '../../src/features/rooms/RoomForm';
import { RepeatField } from '../../src/features/tasks/RepeatField';
import { TaskRow, TaskTile } from '../../src/features/tasks/TaskCard';
import { useCountdown } from '../../src/features/workout/useCountdown';
import { languages, show } from './render';

const task = (change: Partial<Task> = {}): Task => ({
  id: 'task-1',
  owner_id: 'me',
  kind: 'task',
  title: 'Team meeting',
  description: 'Notes',
  emoji: '🙌',
  color: 'blue',
  due_date: '2027-01-10',
  due_time: '10:00:00',
  remind_before: null,
  status: 'progress',
  progress: 48,
  is_private: true,
  completed_at: null,
  created_at: '',
  updated_at: '',
  reactions: [],
  series_id: null,
  series_date: null,
  task_series: null,
  ...change,
});

describe.each(languages)('in %s', (language) => {
  it('shows a task with its time, progress and privacy', () => {
    show(
      <>
        <TaskTile task={task()} onOpen={vi.fn()} />
        <TaskRow task={task({ due_time: null, is_private: false })} onOpen={vi.fn()} />
      </>,
      language,
    );
    expect(document.documentElement.dir).toBe(language === 'ar' ? 'rtl' : 'ltr');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('48');
    expect(
      screen.getByRole('img', { name: language === 'ar' ? 'خاصة' : 'Private' }),
    ).toBeTruthy();
    expect(screen.getByText(language === 'ar' ? 'في أي وقت' : 'Any time')).toBeTruthy();
  });

  it('sends the room settings, and hides options that are switched off', async () => {
    const user = userEvent.setup();
    const submit = vi.fn();
    show(<RoomForm busy={false} action="OK" onSubmit={submit} />, language);
    await user.type(screen.getByRole('textbox'), '  Us ');
    const [daily, weekly] = screen.getAllByRole('switch') as [HTMLElement, HTMLElement];
    await user.selectOptions(screen.getByRole('combobox'), '5');
    await user.click(daily);
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(submit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: 'Us',
        daily_enabled: false,
        weekly_enabled: true,
        weekly_day: 5,
        weekly_time: '20:00',
      }),
    );
    await user.click(weekly);
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('chooses days to repeat, and explains when the first one is', async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    function Page() {
      const [repeat, setRepeat] = useState<Repeat | null>(null);
      return (
        <RepeatField
          repeat={repeat}
          onChange={(next) => {
            changed(next);
            setRepeat(next);
          }}
          // A Sunday.
          date="2027-01-03"
          earliest="2027-01-03"
        />
      );
    }
    show(<Page />, language);
    const [never, daily, days] = screen.getAllByRole('radio') as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ];
    await user.click(daily);
    expect(changed).toHaveBeenLastCalledWith({
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      ends_on: null,
    });
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);

    await user.click(days);
    expect(changed).toHaveBeenLastCalledWith({ weekdays: [0], ends_on: null });
    const boxes = screen.getAllByRole('checkbox');
    // The week starts on Sunday in Arabic and on Monday in English.
    const sunday = boxes[language === 'ar' ? 0 : 6] as HTMLInputElement;
    expect(sunday.checked).toBe(true);
    await user.click(sunday);
    expect(screen.getByRole('alert')).toBeTruthy();
    await user.click(boxes[language === 'ar' ? 3 : 2] as HTMLElement);
    expect(changed).toHaveBeenLastCalledWith({ weekdays: [3], ends_on: null });
    expect(
      screen.getByText(language === 'ar' ? /6 يناير/ : /Wednesday,? 6 January/),
    ).toBeTruthy();

    await user.click(never);
    expect(changed).toHaveBeenLastCalledWith(null);
  });

  it('shows loading, an error with a way out, and the result', async () => {
    const refetch = vi.fn();
    const view = (data: string | undefined, error: unknown) => (
      <Loaded query={{ data, error, refetch }}>{(text) => <p>{text}</p>}</Loaded>
    );
    show(view(undefined, null), language);
    expect(screen.getAllByRole('status')[0]?.textContent).toBeTruthy();
    show(view(undefined, new Error('Failed to fetch')), language);
    await userEvent.click(screen.getByRole('button'));
    expect(refetch).toHaveBeenCalledOnce();
    show(view('Ready', null), language);
    expect(screen.getByText('Ready')).toBeTruthy();
  });
});

it('asks before deleting, and does nothing on cancel', async () => {
  const user = userEvent.setup();
  const answers: boolean[] = [];
  function Page() {
    const { confirm } = useFeedback();
    const ask = async () =>
      answers.push(await confirm({ title: 'Sure?', body: 'Gone', action: 'Delete' }));
    return <button onClick={() => void ask()}>Ask</button>;
  }
  show(<Page />);
  await user.click(screen.getByRole('button', { name: 'Ask' }));
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.click(screen.getByRole('button', { name: 'Ask' }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(answers).toEqual([false, true]));
});

it('offers two choices, and returns the one picked or nothing', async () => {
  const user = userEvent.setup();
  const answers: (string | null)[] = [];
  function Page() {
    const { choose } = useFeedback();
    const ask = async () =>
      answers.push(
        await choose({
          title: 'Which?',
          body: '',
          options: [
            { value: 'one', label: 'One' },
            { value: 'all', label: 'All' },
          ],
        }),
      );
    return <button onClick={() => void ask()}>Ask</button>;
  }
  show(<Page />);
  for (const name of ['One', 'All', 'Cancel']) {
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    await user.click(screen.getByRole('button', { name }));
  }
  await waitFor(() => expect(answers).toEqual(['one', 'all', null]));
});

it('counts repeating tasks only when their day has come', () => {
  const today = '2027-01-10';
  const tomorrow = { due_date: '2027-01-11' };
  expect(hasCome(task({ series_id: 'a', due_date: today }), today)).toBe(true);
  expect(hasCome(task({ series_id: 'a', ...tomorrow }), today)).toBe(false);
  expect(hasCome(task(tomorrow), today)).toBe(true);
});

it('counts down by the clock, once, with extra time', () => {
  vi.useFakeTimers();
  try {
    const finished = vi.fn();
    function Timer() {
      const { left, start, addTime } = useCountdown(finished);
      const [started, setStarted] = useState(false);
      return (
        <button
          onClick={() => {
            if (started) addTime(15);
            else start(30);
            setStarted(true);
          }}
        >
          {left}
        </button>
      );
    }
    show(<Timer />);
    const button = screen.getByRole('button');
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    fireEvent.click(button);
    wait(10_000);
    expect(button.textContent).toBe('20');
    fireEvent.click(button);
    wait(34_000);
    expect(finished).not.toHaveBeenCalled();
    wait(5_000);
    expect(button.textContent).toBe('0');
    expect(finished).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it('predicts the same progress as the database', () => {
  const start = task({ status: 'todo', progress: 0 });
  expect(applyChange(start, { progress: 40 })).toMatchObject({ status: 'progress' });
  expect(applyChange(start, { progress: 100 })).toMatchObject({ status: 'done' });
  const done = applyChange(start, { status: 'done' });
  expect(done).toMatchObject({ progress: 100 });
  expect(applyChange(done, { status: 'progress' })).toMatchObject({ progress: 50 });
  expect(applyChange(done, { progress: 0 })).toMatchObject({ status: 'todo' });
  expect(applyChange(done, { status: 'todo' })).toMatchObject({ progress: 0 });
});

it('highlights the task to do now', () => {
  const at = (id: string, due_time: string | null, status: Task['status'] = 'todo') =>
    task({ id, due_time, status });
  const day = [
    at('any', null),
    at('nine', '09:00:00', 'done'),
    at('ten', '10:00:00'),
    at('noon', '12:00:00'),
  ];
  expect(currentTask(day, '08:00')).toBe('ten');
  expect(currentTask(day, '11:30')).toBe('ten');
  expect(currentTask(day, '12:00')).toBe('noon');
  expect(currentTask([at('any', null)], '12:00')).toBe('any');
  expect(currentTask([at('nine', '09:00:00', 'done')], '12:00')).toBeUndefined();
});

it('greets by the time of day', () => {
  expect([4, 5, 11, 12, 16, 17, 23].map(greetingKey)).toEqual([
    'home.evening',
    'home.morning',
    'home.morning',
    'home.afternoon',
    'home.afternoon',
    'home.evening',
    'home.evening',
  ]);
});

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router';
import { useUserId } from '../../data/session';
import type { Task } from '../../data/tasks';
import { localDate, type IsoDate } from '../../lib/dates';
import { FriendTask } from './FriendTask';
import { TaskEditor } from './TaskEditor';

interface TaskSheets {
  add: (date?: IsoDate) => void;
  open: (task: Task) => void;
}

const TaskSheetsContext = createContext<TaskSheets | null>(null);

export function useTaskSheets(): TaskSheets {
  const sheets = use(TaskSheetsContext);
  if (!sheets) throw new Error('TaskSheetsProvider is missing');
  return sheets;
}

/** Lets any screen open the panel for adding, editing or viewing a task. */
export function TaskSheetsProvider({ children }: { children: ReactNode }) {
  const userId = useUserId();
  const { pathname, search } = useLocation();
  const page = pathname + search;
  const [shown, setShown] = useState<{
    task: Task | null;
    date: IsoDate;
    page: string;
  } | null>(null);
  // Going to another page, for example from a notification, closes the panel for good.
  if (shown && shown.page !== page) setShown(null);
  const sheets = useMemo<TaskSheets>(
    () => ({
      add: (date = localDate()) => setShown({ task: null, date, page }),
      open: (task) => setShown({ task, date: task.due_date, page }),
    }),
    [page],
  );
  const close = useCallback(() => setShown(null), []);
  return (
    <TaskSheetsContext value={sheets}>
      {children}
      {shown &&
        (shown.task && shown.task.owner_id !== userId ? (
          <FriendTask task={shown.task} onClose={close} />
        ) : (
          <TaskEditor task={shown.task} date={shown.date} onClose={close} />
        ))}
    </TaskSheetsContext>
  );
}

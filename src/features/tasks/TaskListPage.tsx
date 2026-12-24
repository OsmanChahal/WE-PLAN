import { Search } from 'lucide-react';
import { useDeferredValue } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Empty, Loaded } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import { ChoiceGroup, cx, inputStyle } from '../../components/ui';
import { useTaskSearch, type TaskStatus } from '../../data/tasks';
import { useToday } from '../../data/useToday';
import { TaskRow } from './TaskCard';
import { useTaskSheets } from './TaskSheets';

const statuses: TaskStatus[] = ['todo', 'progress', 'done'];

export function TaskListPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { open } = useTaskSheets();
  const text = params.get('q') ?? '';
  const status = statuses.find((value) => value === params.get('status')) ?? null;
  const query = useTaskSearch({
    today: useToday(),
    text: useDeferredValue(text),
    status,
  });

  const change = (key: string, value: string) =>
    setParams(
      (current) => {
        if (value) current.set(key, value);
        else current.delete(key);
        return current;
      },
      { replace: true },
    );

  return (
    <Screen>
      <PageHeader title={t('tasks.all')} />
      <div className="mb-6 grid gap-4">
        <SearchBox value={text} onChange={(value) => change('q', value)} />
        <ChoiceGroup
          legend={t('tasks.statusLabel')}
          hideLegend
          className="no-scrollbar -mx-6 flex overflow-x-auto px-6 py-1 *:shrink-0"
          value={status}
          onChange={(value) => change('status', value ?? '')}
          choices={[
            { value: null, label: t('tasks.anyStatus') },
            ...statuses.map((value) => ({ value, label: t(`tasks.status.${value}`) })),
          ]}
        />
      </div>
      <Loaded query={query}>
        {(tasks) =>
          tasks.length === 0 ? (
            <Empty art="🔍" title={t('tasks.nothingFound')} />
          ) : (
            <ul className="grid gap-3">
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskRow task={task} showDate onOpen={() => open(task)} />
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </Screen>
  );
}

export function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute start-5 top-1/2 size-6 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        aria-label={t('tasks.search')}
        placeholder={t('tasks.search')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cx(inputStyle, 'min-h-15 border-transparent bg-soft ps-14')}
      />
    </div>
  );
}

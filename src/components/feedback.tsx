import { CloudOff, RefreshCw } from 'lucide-react';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { errorKey } from '../data/errors';
import { Sheet } from './Sheet';
import { Button, cx } from './ui';

interface Feedback {
  /** A short message at the bottom of the screen. */
  toast: (message: string) => void;
  /** Explains a failed action in plain words. */
  showError: (error: unknown) => void;
  /** Asks before something that cannot be undone. */
  confirm: (question: Question & { action: string }) => Promise<boolean>;
  /** Asks which of two things to do. Null means neither. */
  choose: <T extends string>(
    question: Question & { options: [Option<T>, Option<T>] },
  ) => Promise<T | null>;
}

interface Question {
  title: string;
  body: string;
}

interface Option<T extends string> {
  value: T;
  label: string;
  look?: 'primary' | 'soft' | 'danger';
}

const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const feedback = use(FeedbackContext);
  if (!feedback) throw new Error('FeedbackProvider is missing');
  return feedback;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [question, setQuestion] = useState<
    (Question & { options: Option<string>[] }) | null
  >(null);
  const timer = useRef<number>(undefined);
  const answer = useRef<(value: string | null) => void>(undefined);

  const toast = useCallback((next: string) => {
    setMessage(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(''), 4500);
  }, []);
  const showError = useCallback(
    (error: unknown) => {
      console.error(error);
      toast(t(errorKey(error)));
    },
    [t, toast],
  );
  const ask = useCallback(
    (next: Question & { options: Option<string>[] }) =>
      new Promise<string | null>((resolve) => {
        answer.current = resolve;
        setQuestion(next);
      }),
    [],
  );
  // The top layer keeps messages above open panels, where the browser supports it.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = box.current;
    if (!element?.showPopover) return;
    if (element.matches(':popover-open')) element.hidePopover();
    if (message) element.showPopover();
  }, [message, question]);
  const reply = (value: string | null) => {
    setQuestion(null);
    answer.current?.(value);
  };

  const value = useMemo<Feedback>(
    () => ({
      toast,
      showError,
      confirm: async ({ action, ...next }) =>
        (await ask({
          ...next,
          options: [{ value: 'yes', label: action, look: 'danger' }],
        })) !== null,
      choose: async <T extends string>(
        next: Question & { options: [Option<T>, Option<T>] },
      ) => (await ask(next)) as T | null,
    }),
    [toast, showError, ask],
  );
  return (
    <FeedbackContext value={value}>
      {children}
      <div
        ref={box}
        role="status"
        popover="manual"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-[calc(7rem+env(safe-area-inset-bottom))] z-50 m-0 mx-auto w-fit max-w-[min(24rem,90vw)] overflow-visible border-0 bg-transparent p-0"
      >
        {message && (
          <p className="animate-rise rounded-2xl bg-[#171b45] px-5 py-3 text-center font-medium text-white shadow-float ring-1 ring-white/15">
            {message}
          </p>
        )}
      </div>
      {question && (
        <Sheet title={question.title} onClose={() => reply(null)}>
          <p className="mb-6 text-muted">{question.body}</p>
          {/* Two choices need the full width, one sits next to "Cancel". */}
          <div
            className={cx('grid gap-3', question.options.length === 1 && 'grid-cols-2')}
          >
            {question.options.length === 1 && (
              <Button look="plain" onClick={() => reply(null)}>
                {t('common.cancel')}
              </Button>
            )}
            {question.options.map((option) => (
              <Button
                key={option.value}
                look={option.look}
                onClick={() => reply(option.value)}
              >
                {option.label}
              </Button>
            ))}
            {question.options.length > 1 && (
              <Button look="plain" onClick={() => reply(null)}>
                {t('common.cancel')}
              </Button>
            )}
          </div>
        </Sheet>
      )}
    </FeedbackContext>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-3xl bg-soft" />
      ))}
    </div>
  );
}

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="grid justify-items-center gap-3 py-8 text-center">
      <CloudOff className="size-10 text-muted" aria-hidden="true" />
      <p className="font-medium">{t(errorKey(error))}</p>
      <Button look="soft" onClick={retry}>
        <RefreshCw className="size-5" aria-hidden="true" />
        {t('common.retry')}
      </Button>
    </div>
  );
}

export function Empty({
  art,
  title,
  body,
  children,
}: {
  art: string;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-2 rounded-3xl bg-soft px-6 py-8 text-center">
      <span className="text-4xl" aria-hidden="true">
        {art}
      </span>
      <p className="font-semibold">{title}</p>
      {body && <p className="text-muted">{body}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: unknown;
  refetch: () => unknown;
}

/** Shows the loading, error or finished state of a request. */
export function Loaded<T>({
  query,
  rows,
  children,
}: {
  query: QueryLike<T>;
  rows?: number;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error)
    return <LoadError error={query.error} retry={() => void query.refetch()} />;
  return <Loading rows={rows} />;
}

function watchConnection(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function OfflineNotice() {
  const { t } = useTranslation();
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine);
  if (online) return null;
  return (
    <p
      role="status"
      className="bg-yellow-soft px-6 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-center text-sm font-medium text-yellow-ink"
    >
      {t('common.offline')}
    </p>
  );
}

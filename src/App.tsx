import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createHashRouter,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  useLocation,
  useNavigate,
} from 'react-router';
import { Empty, FeedbackProvider, LoadError, OfflineNotice } from './components/feedback';
import { BottomNav, PageHeader, Screen } from './components/layout';
import { Logo } from './components/Logo';
import { Button } from './components/ui';
import { UpdateNotice } from './components/UpdateNotice';
import { useLiveUpdates } from './data/live';
import { useMe, useUpdateMe, type Settings } from './data/profile';
import { SessionProvider, useSession } from './data/session';
import { LoginPage } from './features/auth/LoginPage';
import { DayPage } from './features/day/DayPage';
import { HomePage } from './features/home/HomePage';
import { OnboardingPage } from './features/onboarding/OnboardingPage';
import { EditRoomPage, RoomPage } from './features/rooms/RoomPage';
import { NewRoomPage, RoomsPage } from './features/rooms/RoomsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { TaskListPage } from './features/tasks/TaskListPage';
import { TaskSheetsProvider, useTaskSheets } from './features/tasks/TaskSheets';
import { ExercisePage, ExercisesPage } from './features/workout/ExercisesPage';
import { PlayPage, SessionPage } from './features/workout/SessionPage';
import { SetupPage } from './features/workout/SetupPage';
import { WorkoutPage } from './features/workout/WorkoutPage';
import { setLanguage, useLanguage } from './i18n';
import { isIsoDate, localTimezone } from './lib/dates';
import { pendingInvite } from './lib/invite';
import { refreshPush } from './lib/push';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // Live updates announce changes, so there is no need to ask again all the time.
      // Without a connection, requests fail at once with a message instead of waiting
      // silently.
      queries: {
        staleTime: 30_000,
        retry: 1,
        networkMode: 'always',
        refetchOnWindowFocus: 'always',
        refetchOnReconnect: 'always',
      },
      mutations: { networkMode: 'always' },
    },
  });
}

/** The routes are separate from the router, so tests can start on any page. */
export const routes = [
  {
    element: <Shell />,
    errorElement: <Crash />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/day/:date?', element: <DayPage /> },
      { path: '/tasks', element: <TaskListPage /> },
      { path: '/rooms', element: <RoomsPage /> },
      { path: '/rooms/new', element: <NewRoomPage /> },
      { path: '/rooms/:roomId', element: <RoomPage /> },
      { path: '/rooms/:roomId/edit', element: <EditRoomPage /> },
      { path: '/workout', element: <WorkoutPage /> },
      { path: '/workout/setup', element: <SetupPage /> },
      { path: '/workout/exercises', element: <ExercisesPage /> },
      { path: '/workout/exercises/:key', element: <ExercisePage /> },
      { path: '/workout/session/:sessionId', element: <SessionPage /> },
      { path: '/workout/session/:sessionId/play', element: <PlayPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export function Providers({
  client,
  children,
}: {
  client: QueryClient;
  children: ReactNode;
}) {
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        <FeedbackProvider>{children}</FeedbackProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}

export function App() {
  const [client] = useState(createQueryClient);
  // Addresses after a # work on GitHub Pages without any server settings.
  const [router] = useState(() => createHashRouter(routes));
  return (
    <CrashGuard>
      <Providers client={client}>
        <RouterProvider router={router} />
        <UpdateNotice />
      </Providers>
    </CrashGuard>
  );
}

/** Decides what to show: loading, signing in, the first questions, or the app. */
function Shell() {
  const session = useSession();
  return (
    <div className="mx-auto min-h-dvh max-w-md bg-page shadow-float">
      <OfflineNotice />
      {session === undefined ? <Splash /> : session ? <SignedIn /> : <LoginPage />}
      <ScrollRestoration />
    </div>
  );
}

function Splash() {
  const { t } = useTranslation();
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <Logo className="size-28 animate-pulse" />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}

function SignedIn() {
  const me = useMe();
  useLiveUpdates();
  if (me.data) {
    return me.data.settings.onboarded_at ? (
      <Main settings={me.data.settings} />
    ) : (
      <OnboardingPage profile={me.data.profile} />
    );
  }
  if (me.error) {
    return (
      <Screen nav={false} className="grid min-h-dvh place-content-center">
        <LoadError error={me.error} retry={() => void me.refetch()} />
      </Screen>
    );
  }
  return <Splash />;
}

function Main({ settings }: { settings: Settings }) {
  useStartUp(settings);
  return (
    <TaskSheetsProvider>
      <Outlet />
      <Navigation />
    </TaskSheetsProvider>
  );
}

function useStartUp(settings: Settings): void {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const language = useLanguage();
  const { mutate: update } = useUpdateMe();

  useEffect(() => {
    // The code is already filled in there.
    if (pendingInvite()) void navigate('/rooms');
    refreshPush()
      .then(() => queryClient.invalidateQueries({ queryKey: ['push'] }))
      .catch((error: unknown) => console.error(error));
  }, [navigate, queryClient]);

  useEffect(() => {
    // The language saved with the account wins, for example on a new phone.
    if (settings.language !== language) setLanguage(settings.language);
    // Only when the saved language changes. The settings page changes both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.language]);

  useEffect(() => {
    // Reminders follow the phone when its owner travels.
    const timezone = localTimezone();
    if (settings.timezone !== timezone) update({ settings: { timezone } });
  }, [settings.timezone, update]);

  useEffect(() => {
    // Notifications tell an open app which page to show.
    const open = (event: MessageEvent<unknown>) => {
      const { data } = event;
      if (typeof data === 'object' && data && 'path' in data) {
        void navigate(String(data.path));
      }
    };
    navigator.serviceWorker?.addEventListener('message', open);
    return () => navigator.serviceWorker?.removeEventListener('message', open);
  }, [navigate]);
}

function Navigation() {
  const { add } = useTaskSheets();
  const { pathname } = useLocation();
  // The workout player uses the whole screen.
  if (pathname.endsWith('/play')) return null;
  const date = /^\/day\/(.+)$/.exec(pathname)?.[1];
  return <BottomNav onAdd={() => add(isIsoDate(date) ? date : undefined)} />;
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <Screen>
      <PageHeader title="WE PLAN" />
      <Empty art="🧭" title={t('errors.page')} />
    </Screen>
  );
}

function Crash() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-4 bg-page p-6 text-center">
      <p className="text-xl font-bold">{t('errors.crash')}</p>
      <Button onClick={() => window.location.replace(import.meta.env.BASE_URL)}>
        {t('common.retry')}
      </Button>
    </main>
  );
}

class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  override render() {
    return this.state.crashed ? <Crash /> : this.props.children;
  }
}

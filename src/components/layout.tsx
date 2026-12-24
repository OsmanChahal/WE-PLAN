import { ArrowLeft, CalendarDays, Dumbbell, House, Plus, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate } from 'react-router';
import { cx, IconButton } from './ui';

/** The phone-width column that every screen lives in. */
export function Screen({
  children,
  nav = true,
  className,
}: {
  children: ReactNode;
  nav?: boolean;
  className?: string;
}) {
  return (
    <main
      className={cx(
        'px-6 pt-[calc(1.5rem+env(safe-area-inset-top))]',
        nav
          ? 'pb-[calc(8rem+env(safe-area-inset-bottom))]'
          : 'pb-[calc(2rem+env(safe-area-inset-bottom))]',
        className,
      )}
    >
      {children}
    </main>
  );
}

export function BackButton({ to }: { to?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <IconButton
      label={t('common.back')}
      onClick={() => {
        const opened = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        // Someone who arrived from a notification has nowhere to go back to.
        if (to || opened === 0) void navigate(to ?? '/', { replace: true });
        else void navigate(-1);
      }}
    >
      <ArrowLeft className="size-6 rtl:-scale-x-100" aria-hidden="true" />
    </IconButton>
  );
}

export function PageHeader({
  title,
  children,
  back = true,
}: {
  title: string;
  children?: ReactNode;
  back?: boolean;
}) {
  return (
    <header className="mb-6 flex min-h-12 items-center gap-4">
      {back && <BackButton />}
      <h1 className="min-w-0 flex-1 text-2xl font-bold text-balance break-words">
        {title}
      </h1>
      {children}
    </header>
  );
}

const tabs = [
  { to: '/', key: 'nav.home', icon: House },
  { to: '/day', key: 'nav.calendar', icon: CalendarDays },
  { to: '/workout', key: 'nav.workout', icon: Dumbbell },
  { to: '/rooms', key: 'nav.friends', icon: Users },
] as const;

export function BottomNav({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  const link = ({ to, key, icon: Icon }: (typeof tabs)[number]) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cx(
          'grid min-h-14 flex-1 place-items-center content-center gap-0.5 rounded-2xl text-xs font-medium',
          isActive ? 'text-brand-ink' : 'text-muted',
        )
      }
    >
      <Icon className="size-6" aria-hidden="true" />
      {t(key)}
    </NavLink>
  );
  return (
    <nav
      aria-label={t('nav.label')}
      className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-md items-center gap-1 rounded-t-3xl border-t border-line bg-page px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
    >
      {tabs.slice(0, 2).map(link)}
      <button
        type="button"
        aria-label={t('tasks.add')}
        onClick={onAdd}
        className="-mt-9 grid size-16 shrink-0 place-items-center rounded-full border-4 border-page bg-brand text-white shadow-float transition active:scale-95"
      >
        <Plus className="size-7" aria-hidden="true" />
      </button>
      {tabs.slice(2).map(link)}
    </nav>
  );
}

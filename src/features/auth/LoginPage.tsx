import { Bell, Dumbbell, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from '../../components/feedback';
import { Screen } from '../../components/layout';
import { Logo } from '../../components/Logo';
import { Pattern } from '../../components/Pattern';
import { Button } from '../../components/ui';
import { signInWithGoogle } from '../../data/session';
import { setLanguage, useLanguage } from '../../i18n';
import { pendingInvite, showCode } from '../../lib/invite';
import { isIos, isStandalone } from '../../lib/platform';
import { InstallSheet } from '../settings/PhoneSetup';

/** Google sends people back with a reason in the address when signing in fails. */
function takeSignInError(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('error')) return false;
  console.error(url.searchParams.get('error_description'));
  for (const name of ['error', 'error_code', 'error_description']) {
    url.searchParams.delete(name);
  }
  window.history.replaceState(window.history.state, '', url);
  return true;
}

export function LoginPage() {
  const { t } = useTranslation();
  const language = useLanguage();
  const { showError, toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const invite = pendingInvite();
  // On iPhones the installed app does not share the sign-in with Safari, so it is
  // better to install first.
  const installFirst = isIos() && !isStandalone();

  useEffect(() => {
    if (takeSignInError()) toast(t('errors.signIn'));
  }, [t, toast]);

  const signIn = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  };

  const google = (
    <Button
      look={installFirst ? 'plain' : 'primary'}
      busy={busy}
      onClick={() => void signIn()}
    >
      {!busy && <GoogleMark />}
      {t('login.google')}
    </Button>
  );

  return (
    <Screen
      nav={false}
      className="relative flex min-h-dvh flex-col overflow-hidden bg-page"
    >
      <Pattern className="text-brand/6" />
      <div className="relative flex justify-end">
        <button
          type="button"
          lang={language === 'en' ? 'ar' : 'en'}
          onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
          className="min-h-12 rounded-full bg-soft px-5 font-semibold"
        >
          {language === 'en' ? 'العربية' : 'English'}
        </button>
      </div>
      <div className="relative my-auto grid gap-8 py-8">
        <div>
          <Logo className="-ms-3 size-28" />
          <h1 className="text-4xl font-extrabold">WE PLAN</h1>
          <p className="mt-3 text-xl text-balance text-muted">{t('login.tagline')}</p>
        </div>
        <ul className="grid gap-4 font-medium">
          {[
            {
              icon: Users,
              text: t('login.point1'),
              style: 'bg-blue-soft text-brand-ink',
            },
            { icon: Bell, text: t('login.point2'), style: 'bg-red-soft text-red-ink' },
            {
              icon: Dumbbell,
              text: t('login.point3'),
              style: 'bg-green-soft text-green-ink',
            },
          ].map(({ icon: Icon, text, style }) => (
            <li key={text} className="flex items-center gap-4">
              <span
                className={`grid size-12 shrink-0 place-items-center rounded-2xl ${style}`}
              >
                <Icon className="size-6" aria-hidden="true" />
              </span>
              {text}
            </li>
          ))}
        </ul>
        {invite && (
          <p className="rounded-2xl bg-brand-soft p-4 text-center">
            {t(installFirst ? 'login.inviteInstall' : 'login.invite')}{' '}
            <bdi dir="ltr" className="font-bold tracking-wider text-brand-ink select-all">
              {showCode(invite)}
            </bdi>
          </p>
        )}
      </div>
      <div className="relative grid gap-3">
        {installFirst && (
          <>
            <Button onClick={() => setInstalling(true)}>{t('install.first')}</Button>
            <p className="text-center text-sm text-muted">{t('install.firstWhy')}</p>
          </>
        )}
        {google}
      </div>
      {installing && <InstallSheet onClose={() => setInstalling(false)} />}
    </Screen>
  );
}

function GoogleMark() {
  return (
    <span className="grid size-7 place-items-center rounded-full bg-white">
      <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8H1.3v3.1A12 12 0 0 0 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.8c1.8 0 3.4.6 4.6 1.8L20 3.2A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8Z"
        />
      </svg>
    </span>
  );
}

import { ChevronRight, LogOut, Smartphone } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Loaded, useFeedback } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import {
  Avatar,
  Button,
  ChoiceGroup,
  Field,
  inputStyle,
  Switch,
} from '../../components/ui';
import {
  useMe,
  usePreferences,
  useUpdateMe,
  useUpdatePreference,
  type Gender,
  type PreferenceKey,
  type Profile,
  type Settings,
} from '../../data/profile';
import { deleteAccount, signOut } from '../../data/session';
import { setLanguage, useLanguage } from '../../i18n';
import type { Language } from '../../lib/dates';
import { setTheme, useTheme, type ThemeChoice } from '../../lib/theme';
import { InstallSheet, usePushState, useTurnOnPush } from './PhoneSetup';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-3xl bg-soft p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const query = useMe();
  return (
    <Screen>
      <PageHeader title={t('settings.title')} />
      <div className="grid gap-5">
        <Loaded query={query}>
          {({ profile, settings }) => (
            <ProfileForm profile={profile} settings={settings} />
          )}
        </Loaded>
        <Appearance />
        <Notifications />
        <Account />
      </div>
    </Screen>
  );
}

function ProfileForm({ profile, settings }: { profile: Profile; settings: Settings }) {
  const { t } = useTranslation();
  const { toast, showError } = useFeedback();
  const update = useUpdateMe();
  const [name, setName] = useState(profile.display_name);
  const save = (event: FormEvent) => {
    event.preventDefault();
    update.mutate(
      { display_name: name },
      { onSuccess: () => toast(t('settings.saved')), onError: showError },
    );
  };
  return (
    <Section title={t('settings.profile')}>
      <form onSubmit={save} className="flex items-end gap-3">
        <Avatar name={profile.display_name} url={profile.avatar_url} />
        <div className="min-w-0 flex-1">
          <Field label={t('settings.name')}>
            {(ids) => (
              <input
                {...ids}
                required
                maxLength={40}
                pattern=".*\S.*"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputStyle}
              />
            )}
          </Field>
        </div>
        <Button
          type="submit"
          look="soft"
          busy={update.isPending}
          disabled={name.trim() === profile.display_name}
        >
          {t('common.save')}
        </Button>
      </form>
      <ChoiceGroup<Gender>
        legend={t('settings.gender')}
        value={settings.gender ?? undefined}
        onChange={(gender) =>
          update.mutate({ settings: { gender } }, { onError: showError })
        }
        choices={[
          { value: 'male', label: t('settings.male') },
          { value: 'female', label: t('settings.female') },
        ]}
      />
      <p className="text-sm text-muted">{t('settings.genderHint')}</p>
    </Section>
  );
}

function Appearance() {
  const { t } = useTranslation();
  const language = useLanguage();
  const theme = useTheme();
  const { showError } = useFeedback();
  const update = useUpdateMe();
  return (
    <Section title={t('settings.appearance')}>
      <ChoiceGroup<Language>
        legend={t('settings.language')}
        value={language}
        onChange={(next) => {
          setLanguage(next);
          // Notifications are written in this language too.
          update.mutate({ settings: { language: next } }, { onError: showError });
        }}
        choices={[
          { value: 'en', label: 'English' },
          { value: 'ar', label: 'العربية' },
        ]}
      />
      <ChoiceGroup<ThemeChoice>
        legend={t('settings.theme')}
        className="grid grid-cols-3"
        value={theme}
        onChange={setTheme}
        choices={[
          { value: 'system', label: t('settings.system') },
          { value: 'light', label: t('settings.light') },
          { value: 'dark', label: t('settings.dark') },
        ]}
      />
    </Section>
  );
}

const preferenceKeys: PreferenceKey[] = [
  'daily_summary',
  'weekly_summary',
  'reminders',
  'reactions',
];

function Notifications() {
  const { t } = useTranslation();
  const { showError } = useFeedback();
  const push = usePushState();
  const { turnOn, busy } = useTurnOnPush();
  const preferences = usePreferences();
  const update = useUpdatePreference();
  const [installing, setInstalling] = useState(false);
  return (
    <Section title={t('push.section')}>
      {push.data === 'off' && (
        <Button busy={busy} onClick={() => void turnOn()}>
          {t('push.turnOn')}
        </Button>
      )}
      {push.data && push.data !== 'off' && (
        <p className="font-medium" role="status">
          {t(`push.state.${push.data}`)}
        </p>
      )}
      <button
        type="button"
        onClick={() => setInstalling(true)}
        className="flex min-h-12 items-center gap-3 font-medium"
      >
        <Smartphone className="size-5" aria-hidden="true" />
        {t('install.title')}
        <ChevronRight
          className="ms-auto size-5 text-muted rtl:-scale-x-100"
          aria-hidden="true"
        />
      </button>
      {installing && <InstallSheet onClose={() => setInstalling(false)} />}
      <Loaded query={preferences} rows={1}>
        {(values) => (
          <div className="divide-y divide-line">
            {preferenceKeys.map((key) => (
              <Switch
                key={key}
                label={t(`push.kinds.${key}`)}
                checked={values[key]}
                onChange={(on) => update.mutate({ [key]: on }, { onError: showError })}
              />
            ))}
          </div>
        )}
      </Loaded>
    </Section>
  );
}

function Account() {
  const { t } = useTranslation();
  const { showError, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  };
  const askDelete = async () => {
    const yes = await confirm({
      title: t('settings.deleteTitle'),
      body: t('settings.deleteBody'),
      action: t('settings.delete'),
    });
    if (yes) await run(deleteAccount);
  };
  return (
    <div className="grid gap-3">
      <Button look="plain" disabled={busy} onClick={() => void run(signOut)}>
        <LogOut className="size-5 rtl:-scale-x-100" aria-hidden="true" />
        {t('settings.signOut')}
      </Button>
      <Button look="danger" disabled={busy} onClick={() => void askDelete()}>
        {t('settings.delete')}
      </Button>
    </div>
  );
}

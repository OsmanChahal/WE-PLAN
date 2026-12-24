import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Download, EllipsisVertical, Share, SquarePlus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from '../../components/feedback';
import { Sheet } from '../../components/Sheet';
import { Button, IconButton } from '../../components/ui';
import { useInstallPrompt } from '../../lib/installPrompt';
import { isIos, isStandalone } from '../../lib/platform';
import { getPushState, turnOnPush } from '../../lib/push';
import { readStored, writeStored } from '../../lib/storage';

export function usePushState() {
  return useQuery({
    queryKey: ['push'],
    queryFn: () => getPushState(isIos(), isStandalone()),
    // Reads the phone, not the network.
    networkMode: 'always',
    staleTime: 0,
  });
}

export function useTurnOnPush() {
  const { t } = useTranslation();
  const { toast, showError } = useFeedback();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const turnOn = async () => {
    setBusy(true);
    try {
      const state = await turnOnPush();
      if (state === 'on') toast(t('push.isOn'));
      if (state === 'blocked') toast(t('push.blocked'));
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      await queryClient.invalidateQueries({ queryKey: ['push'] });
    }
  };
  return { turnOn, busy };
}

export function InstallSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const install = useInstallPrompt();
  const steps: { icon: ReactNode; text: string }[] = isIos()
    ? [
        { icon: <Share />, text: t('install.ios1') },
        { icon: <SquarePlus />, text: t('install.ios2') },
        { icon: <Bell />, text: t('install.ios3') },
      ]
    : [
        { icon: <EllipsisVertical />, text: t('install.android1') },
        { icon: <Download />, text: t('install.android2') },
        { icon: <Bell />, text: t('install.android3') },
      ];
  return (
    <Sheet title={t('install.title')} onClose={onClose}>
      <div className="grid gap-5">
        <p className="text-muted">{t('install.why')}</p>
        {install ? (
          <Button onClick={() => void install().then(onClose)}>
            <Download className="size-5" aria-hidden="true" />
            {t('install.button')}
          </Button>
        ) : (
          <ol className="grid gap-3">
            {steps.map((step, index) => (
              <li
                key={step.text}
                className="flex items-center gap-4 rounded-2xl bg-soft p-4"
              >
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink"
                  aria-hidden="true"
                >
                  {step.icon}
                </span>
                <span>
                  <span className="font-bold">{index + 1}. </span>
                  {step.text}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Sheet>
  );
}

/** On the home screen until the app is installed and notifications are on. */
export function PhoneSetupCard() {
  const { t } = useTranslation();
  const { data: push } = usePushState();
  const { turnOn, busy } = useTurnOnPush();
  const [installing, setInstalling] = useState(false);
  const install = !isStandalone();
  const step = install ? 'install' : 'push';
  const [hidden, setHidden] = useState(() => readStored('hide-setup'));

  if (hidden === step || push === undefined) return null;
  if (!install && push !== 'off') return null;

  return (
    <section
      aria-label={t(install ? 'install.title' : 'push.title')}
      className="relative mb-7 grid gap-3 rounded-3xl bg-brand-soft p-5 pe-14"
    >
      <h2 className="font-bold">{t(install ? 'install.title' : 'push.title')}</h2>
      <p className="text-sm text-muted">{t(install ? 'install.why' : 'push.why')}</p>
      <Button
        className="justify-self-start"
        busy={busy}
        onClick={() => (install ? setInstalling(true) : void turnOn())}
      >
        {t(install ? 'install.how' : 'push.turnOn')}
      </Button>
      <IconButton
        label={t('common.dismiss')}
        className="absolute end-1 top-1 bg-transparent"
        onClick={() => {
          writeStored('hide-setup', step);
          setHidden(step);
        }}
      >
        <X className="size-5" aria-hidden="true" />
      </IconButton>
      {installing && <InstallSheet onClose={() => setInstalling(false)} />}
    </section>
  );
}

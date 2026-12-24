import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from '../../components/feedback';
import { Screen } from '../../components/layout';
import { Logo } from '../../components/Logo';
import { Button, ChoiceGroup, Field, inputStyle } from '../../components/ui';
import { useUpdateMe, type Gender, type Profile } from '../../data/profile';
import { setLanguage, useLanguage } from '../../i18n';
import { localTimezone, type Language } from '../../lib/dates';

/** The first screen after signing in for the first time. */
export function OnboardingPage({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { showError } = useFeedback();
  const update = useUpdateMe();
  const [name, setName] = useState(profile.display_name);
  const [gender, setGender] = useState<Gender>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!gender) return;
    update.mutate(
      {
        display_name: name,
        settings: {
          gender,
          language,
          timezone: localTimezone(),
          onboarded_at: new Date().toISOString(),
        },
      },
      { onError: showError },
    );
  };

  return (
    <Screen nav={false} className="flex min-h-dvh flex-col">
      <Logo className="-ms-2 size-20" />
      <h1 className="mt-2 text-3xl font-bold">{t('onboarding.title')}</h1>
      <p className="mt-2 mb-8 text-muted">{t('onboarding.body')}</p>
      <form onSubmit={submit} className="flex flex-1 flex-col gap-6">
        <ChoiceGroup<Language>
          legend={t('settings.language')}
          value={language}
          onChange={setLanguage}
          choices={[
            { value: 'en', label: 'English' },
            { value: 'ar', label: 'العربية' },
          ]}
        />
        <Field label={t('settings.name')} hint={t('onboarding.nameHint')}>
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
        <div className="grid gap-2">
          <ChoiceGroup<Gender>
            legend={t('settings.gender')}
            value={gender}
            onChange={setGender}
            choices={[
              { value: 'male', label: t('settings.male') },
              { value: 'female', label: t('settings.female') },
            ]}
          />
          <p className="text-sm text-muted">{t('settings.genderHint')}</p>
        </div>
        <Button
          type="submit"
          busy={update.isPending}
          disabled={!gender || !name.trim()}
          className="mt-auto"
        >
          {t('onboarding.start')}
        </Button>
      </form>
    </Screen>
  );
}

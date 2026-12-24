import { Building2, House } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Loaded, useFeedback } from '../../components/feedback';
import { PageHeader, Screen } from '../../components/layout';
import {
  Button,
  ChoiceGroup,
  Field,
  inputStyle,
  MultiChoice,
  ProgressBar,
} from '../../components/ui';
import { useCreatePlan, useFitnessAnswers } from '../../data/workouts';
import { useToday } from '../../data/useToday';
import { useLanguage } from '../../i18n';
import { addDays, firstWeekday, formatWeekday } from '../../lib/dates';
import { generatePlan, planDays } from './generator';
import type { FitnessAnswers } from './library';

const goals = ['abs', 'fitness', 'strength', 'fat_loss', 'flexibility'] as const;
const equipment = ['mat', 'dumbbells', 'bands', 'pull_up_bar', 'bench'] as const;
const levels = ['beginner', 'intermediate', 'advanced'] as const;
const injuries = ['back', 'knee', 'shoulder', 'wrist', 'neck', 'ankle'] as const;
const minutes = [15, 30, 45, 60];
const stepCount = 6;

export function SetupPage() {
  const { t } = useTranslation();
  const query = useFitnessAnswers();
  return (
    <Screen>
      <PageHeader title={t('workout.setup')} />
      <Loaded query={query}>{(saved) => <Questions saved={saved} />}</Loaded>
    </Screen>
  );
}

function Questions({ saved }: { saved: FitnessAnswers | null }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const today = useToday();
  const navigate = useNavigate();
  const { toast, showError } = useFeedback();
  const create = useCreatePlan();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Partial<FitnessAnswers>>(() =>
    saved
      ? {
          goals: saved.goals,
          location: saved.location,
          equipment: saved.equipment,
          level: saved.level,
          training_days: saved.training_days,
          session_minutes: saved.session_minutes,
          preferred_time: saved.preferred_time.slice(0, 5),
          injuries: saved.injuries,
        }
      : { equipment: [], injuries: [], preferred_time: '18:00' },
  );
  const set = (change: Partial<FitnessAnswers>) =>
    setForm((current) => ({ ...current, ...change }));

  const complete = [
    Boolean(form.goals?.length),
    Boolean(form.location),
    Boolean(form.level),
    Boolean(form.training_days?.length),
    Boolean(form.session_minutes && form.preferred_time),
    true,
  ];

  const finish = () => {
    const answers = form as FitnessAnswers;
    create.mutate(
      {
        answers,
        sessions: generatePlan(answers, today),
        startsOn: today,
        endsOn: addDays(today, planDays - 1),
        titles: {
          abs: t('workout.focus.abs'),
          full_body: t('workout.focus.full_body'),
          upper: t('workout.focus.upper'),
          lower: t('workout.focus.lower'),
          cardio: t('workout.focus.cardio'),
          mobility: t('workout.focus.mobility'),
        },
      },
      {
        onSuccess: () => {
          toast(t('workout.planReady'));
          void navigate('/workout', { replace: true });
        },
        onError: showError,
      },
    );
  };

  const questions = [
    <MultiChoice
      key="goals"
      legend={t('workout.ask.goals')}
      className="grid"
      values={form.goals ?? []}
      onChange={(value) => set({ goals: value })}
      choices={goals.map((value) => ({ value, label: t(`workout.goals.${value}`) }))}
    />,
    <div key="place" className="grid gap-6">
      <ChoiceGroup
        legend={t('workout.ask.location')}
        value={form.location}
        onChange={(location) => set({ location })}
        choices={[
          {
            value: 'home',
            label: t('workout.home'),
            icon: <House className="size-5" aria-hidden="true" />,
          },
          {
            value: 'gym',
            label: t('workout.gym'),
            icon: <Building2 className="size-5" aria-hidden="true" />,
          },
        ]}
      />
      {form.location === 'home' && (
        <MultiChoice
          legend={t('workout.ask.equipment')}
          values={form.equipment ?? []}
          onChange={(value) => set({ equipment: value })}
          choices={equipment.map((value) => ({
            value,
            label: t(`workout.equipment.${value}`),
          }))}
        />
      )}
    </div>,
    <ChoiceGroup
      key="level"
      legend={t('workout.ask.level')}
      className="grid"
      value={form.level}
      onChange={(level) => set({ level })}
      choices={levels.map((value) => ({ value, label: t(`workout.levels.${value}`) }))}
    />,
    <MultiChoice
      key="days"
      legend={t('workout.ask.days')}
      values={form.training_days ?? []}
      onChange={(value) => set({ training_days: value })}
      choices={Array.from({ length: 7 }, (_, i) => (firstWeekday[language] + i) % 7).map(
        (value) => ({ value, label: formatWeekday(value, language, 'long') }),
      )}
    />,
    <div key="time" className="grid gap-6">
      <ChoiceGroup
        legend={t('workout.ask.minutes')}
        value={form.session_minutes}
        onChange={(session_minutes) => set({ session_minutes })}
        choices={minutes.map((value) => ({
          value,
          label: t('workout.minutes', { count: value }),
        }))}
      />
      <Field label={t('workout.ask.time')}>
        {(ids) => (
          <input
            {...ids}
            type="time"
            required
            value={form.preferred_time}
            onChange={(event) => set({ preferred_time: event.target.value })}
            className={inputStyle}
          />
        )}
      </Field>
    </div>,
    <div key="injuries" className="grid gap-4">
      <MultiChoice
        legend={t('workout.ask.injuries')}
        values={form.injuries ?? []}
        onChange={(value) => set({ injuries: value })}
        choices={injuries.map((value) => ({
          value,
          label: t(`workout.injuries.${value}`),
        }))}
      />
      <p className="text-sm text-muted">{t('workout.private')}</p>
      <p className="rounded-2xl bg-yellow-soft p-4 text-sm text-yellow-ink">
        {t('workout.safety')}
      </p>
    </div>,
  ];

  const last = step === stepCount - 1;
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (last) finish();
        else setStep(step + 1);
      }}
    >
      <div className="grid gap-2">
        <p className="text-sm text-muted">
          {t('workout.step', { step: step + 1, total: stepCount })}
        </p>
        <ProgressBar value={((step + 1) / stepCount) * 100} label={t('workout.setup')} />
      </div>
      {questions[step]}
      <div className="grid grid-cols-2 gap-3">
        <Button look="plain" disabled={step === 0} onClick={() => setStep(step - 1)}>
          {t('common.back')}
        </Button>
        <Button type="submit" busy={create.isPending} disabled={!complete[step]}>
          {t(last ? 'workout.create' : 'common.next')}
        </Button>
      </div>
    </form>
  );
}

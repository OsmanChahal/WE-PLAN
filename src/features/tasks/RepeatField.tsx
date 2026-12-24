import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceGroup, cx, Field, inputStyle, MultiChoice } from '../../components/ui';
import type { Repeat } from '../../data/tasks';
import { useLanguage } from '../../i18n';
import {
  addDays,
  firstWeekday,
  formatDate,
  formatWeekday,
  weekday,
  type IsoDate,
} from '../../lib/dates';

export const everyDay = [0, 1, 2, 3, 4, 5, 6];

/** The first day on or after `date` that the repeat covers. */
export function firstRepeat(weekdays: number[], date: IsoDate): IsoDate {
  return (
    everyDay
      .map((count) => addDays(date, count))
      .find((day) => weekdays.includes(weekday(day))) ?? date
  );
}

/** Never, every day or chosen weekdays, with an optional last day. */
export function RepeatField({
  repeat,
  onChange,
  date,
  earliest,
}: {
  repeat: Repeat | null;
  onChange: (repeat: Repeat | null) => void;
  /** The date in the form. */
  date: IsoDate;
  /** The first day that can still get a task. */
  earliest: IsoDate;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  // Kept apart, because someone may tick all seven days one by one.
  const [choosing, setChoosing] = useState(repeat !== null && repeat.weekdays.length < 7);
  const start = firstRepeat(repeat?.weekdays ?? everyDay, earliest);
  const mode = repeat === null ? 'never' : choosing ? 'days' : 'daily';

  const setMode = (next: 'never' | 'daily' | 'days') => {
    setChoosing(next === 'days');
    if (next === 'never') onChange(null);
    else {
      onChange({
        weekdays: next === 'daily' ? everyDay : [weekday(date)],
        ends_on: repeat?.ends_on ?? null,
      });
    }
  };

  return (
    <div className="grid gap-3">
      <ChoiceGroup
        legend={t('repeat.label')}
        className="grid grid-cols-3"
        value={mode}
        onChange={setMode}
        choices={[
          { value: 'never', label: t('repeat.never') },
          { value: 'daily', label: t('repeat.daily') },
          { value: 'days', label: t('repeat.days') },
        ]}
      />
      {repeat && choosing && (
        <MultiChoice
          legend={t('repeat.which')}
          hideLegend
          className="grid grid-cols-4"
          values={repeat.weekdays}
          onChange={(weekdays) => onChange({ ...repeat, weekdays })}
          choices={everyDay.map((_, i) => {
            const day = (firstWeekday[language] + i) % 7;
            return { value: day, label: formatWeekday(day, language) };
          })}
        />
      )}
      {repeat && repeat.weekdays.length === 0 && (
        <p role="alert" className="text-sm text-danger-ink">
          {t('repeat.chooseOne')}
        </p>
      )}
      {repeat && repeat.weekdays.length > 0 && (
        <>
          {start !== date && (
            <p className="text-sm text-muted">
              {t('repeat.first', { date: formatDate(start, language) })}
            </p>
          )}
          <Field label={t('repeat.until')} hint={t('repeat.untilHint')}>
            {(ids) => (
              <input
                {...ids}
                type="date"
                min={start}
                value={repeat.ends_on ?? ''}
                onChange={(event) =>
                  onChange({ ...repeat, ends_on: event.target.value || null })
                }
                className={cx(inputStyle, 'min-w-0')}
              />
            )}
          </Field>
        </>
      )}
    </div>
  );
}

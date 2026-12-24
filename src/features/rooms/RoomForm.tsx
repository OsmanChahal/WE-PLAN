import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, inputStyle, Switch } from '../../components/ui';
import type { RoomSettings } from '../../data/rooms';
import { useLanguage } from '../../i18n';
import { firstWeekday, formatWeekday, localTimezone } from '../../lib/dates';

const defaults = (): RoomSettings => ({
  name: '',
  timezone: localTimezone(),
  daily_enabled: true,
  daily_time: '21:00',
  weekly_enabled: true,
  weekly_day: 0,
  weekly_time: '20:00',
});

/** The room name and when its summaries are sent. Used for new and existing rooms. */
export function RoomForm({
  room,
  busy,
  action,
  onSubmit,
}: {
  room?: RoomSettings;
  busy: boolean;
  action: string;
  onSubmit: (settings: RoomSettings) => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [form, setForm] = useState<RoomSettings>(() =>
    room
      ? {
          name: room.name,
          timezone: room.timezone,
          daily_enabled: room.daily_enabled,
          daily_time: room.daily_time.slice(0, 5),
          weekly_enabled: room.weekly_enabled,
          weekly_day: room.weekly_day,
          weekly_time: room.weekly_time.slice(0, 5),
        }
      : defaults(),
  );
  const set = (change: Partial<RoomSettings>) =>
    setForm((current) => ({ ...current, ...change }));
  const phoneTimezone = localTimezone();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ ...form, name: form.name.trim() });
  };

  return (
    <form onSubmit={submit} className="grid gap-5">
      <Field label={t('rooms.name')}>
        {(ids) => (
          <input
            {...ids}
            required
            maxLength={40}
            pattern=".*\S.*"
            title={t('rooms.nameNeeded')}
            placeholder={t('rooms.nameExample')}
            value={form.name}
            onChange={(event) => set({ name: event.target.value })}
            className={inputStyle}
          />
        )}
      </Field>

      <section className="grid gap-3 rounded-3xl bg-soft p-5">
        <Switch
          label={t('rooms.daily')}
          hint={t('rooms.dailyHint')}
          checked={form.daily_enabled}
          onChange={(daily_enabled) => set({ daily_enabled })}
        />
        {form.daily_enabled && (
          <Field label={t('rooms.dailyTime')}>
            {(ids) => (
              <input
                {...ids}
                type="time"
                required
                value={form.daily_time}
                onChange={(event) => set({ daily_time: event.target.value })}
                className={inputStyle}
              />
            )}
          </Field>
        )}
      </section>

      <section className="grid gap-3 rounded-3xl bg-soft p-5">
        <Switch
          label={t('rooms.weekly')}
          hint={t('rooms.weeklyHint')}
          checked={form.weekly_enabled}
          onChange={(weekly_enabled) => set({ weekly_enabled })}
        />
        {form.weekly_enabled && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('rooms.weeklyDay')}>
              {(ids) => (
                <select
                  {...ids}
                  value={form.weekly_day}
                  onChange={(event) => set({ weekly_day: Number(event.target.value) })}
                  className={inputStyle}
                >
                  {Array.from(
                    { length: 7 },
                    (_, i) => (firstWeekday[language] + i) % 7,
                  ).map((day) => (
                    <option key={day} value={day}>
                      {formatWeekday(day, language, 'long')}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t('rooms.weeklyTime')}>
              {(ids) => (
                <input
                  {...ids}
                  type="time"
                  required
                  value={form.weekly_time}
                  onChange={(event) => set({ weekly_time: event.target.value })}
                  className={inputStyle}
                />
              )}
            </Field>
          </div>
        )}
      </section>

      <div className="text-sm text-muted">
        <p>
          {t('rooms.timezone')} <bdi className="font-medium">{form.timezone}</bdi>
        </p>
        {form.timezone !== phoneTimezone && (
          <button
            type="button"
            className="min-h-12 font-semibold text-brand-ink"
            onClick={() => set({ timezone: phoneTimezone })}
          >
            {t('rooms.useMyTimezone', { zone: phoneTimezone })}
          </button>
        )}
      </div>

      <Button type="submit" busy={busy}>
        {action}
      </Button>
    </form>
  );
}

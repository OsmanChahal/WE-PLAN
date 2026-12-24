import { LoaderCircle } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useId } from 'react';

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

const buttonStyles = {
  primary: 'bg-brand text-white shadow-card',
  soft: 'bg-brand-soft text-brand-ink',
  plain: 'bg-soft text-ink',
  danger: 'bg-red-soft text-danger-ink',
};

export function Button({
  look = 'primary',
  busy = false,
  className,
  children,
  disabled,
  ...props
}: ComponentProps<'button'> & { look?: keyof typeof buttonStyles; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-3 font-semibold transition active:scale-[0.98] disabled:opacity-60',
        buttonStyles[look],
        className,
      )}
    >
      {busy && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  ...props
}: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className={cx(
        'grid size-12 shrink-0 place-items-center rounded-full bg-soft text-ink transition active:scale-95',
        className,
      )}
    />
  );
}

export const inputStyle =
  'min-h-12 w-full rounded-2xl border border-control bg-raised px-4 py-3 text-ink';

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; 'aria-describedby': string | undefined }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({ id, 'aria-describedby': hint ? hintId : undefined })}
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const hintId = useId();
  return (
    <label className="flex min-h-14 items-center justify-between gap-4 py-2">
      <span>
        <span className="block font-medium">{label}</span>
        {hint && (
          <span id={hintId} className="block text-sm text-muted">
            {hint}
          </span>
        )}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className="relative h-8 w-14 shrink-0 rounded-full bg-control transition peer-checked:bg-brand peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-ink peer-disabled:opacity-50 after:absolute after:start-1 after:top-1 after:size-6 after:rounded-full after:bg-white after:transition-all peer-checked:after:start-7"
      />
    </label>
  );
}

export interface Choice<T> {
  value: T;
  label: string;
  icon?: ReactNode;
}

const chipStyle =
  'flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-raised px-4 py-2 text-center font-medium transition has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-ink';

/** Pick exactly one. */
export function ChoiceGroup<T extends string | number | null>({
  legend,
  hideLegend,
  choices,
  value,
  onChange,
  className = 'grid grid-cols-2',
}: {
  legend: string;
  hideLegend?: boolean;
  choices: Choice<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 text-sm font-semibold'}>
        {legend}
      </legend>
      <div className={cx('gap-2', className)}>
        {choices.map((choice) => (
          <label key={String(choice.value)} className={chipStyle}>
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
            />
            {choice.icon}
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Pick any number. */
export function MultiChoice<T extends string | number>({
  legend,
  hideLegend,
  choices,
  values,
  onChange,
  className = 'grid grid-cols-2',
}: {
  legend: string;
  hideLegend?: boolean;
  choices: Choice<T>[];
  values: T[];
  onChange: (values: T[]) => void;
  className?: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 text-sm font-semibold'}>
        {legend}
      </legend>
      <div className={cx('gap-2', className)}>
        {choices.map((choice) => (
          <label key={choice.value} className={chipStyle}>
            <input
              type="checkbox"
              className="sr-only"
              checked={values.includes(choice.value)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...values, choice.value]
                    : values.filter((value) => value !== choice.value),
                )
              }
            />
            {choice.icon}
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ProgressBar({
  value,
  label,
  onCard = false,
}: {
  value: number;
  label: string;
  onCard?: boolean;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx('relative h-1.5 rounded-full', onCard ? 'bg-current/30' : 'bg-line')}
    >
      <div
        className={cx(
          'h-full rounded-full transition-[width] duration-500',
          onCard ? 'bg-current' : 'bg-brand',
        )}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

export function Avatar({
  name,
  url,
  className = 'size-12',
}: {
  name: string;
  url: string | null;
  className?: string;
}) {
  const style = cx('shrink-0 rounded-2xl object-cover', className);
  if (url) {
    // Google refuses to show pictures when it is told which site asks.
    return <img src={url} alt="" referrerPolicy="no-referrer" className={style} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cx(
        style,
        'grid place-items-center bg-[#ffc93c] font-bold text-[#3a2a00] uppercase',
      )}
    >
      {[...name][0]}
    </span>
  );
}

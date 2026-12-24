import type { TaskColor } from '../../data/tasks';

/** Complete class names, because Tailwind cannot find ones built from pieces. */
export const colorStyles: Record<
  TaskColor,
  { solid: string; dot: string; soft: string; ink: string; pattern: string }
> = {
  blue: {
    solid: 'bg-card-blue text-white',
    dot: 'bg-card-blue',
    soft: 'bg-blue-soft',
    ink: 'text-brand-ink',
    pattern: 'text-brand/8',
  },
  red: {
    solid: 'bg-card-red text-white',
    dot: 'bg-card-red',
    soft: 'bg-red-soft',
    ink: 'text-red-ink',
    pattern: 'text-red-ink/7',
  },
  yellow: {
    solid: 'bg-card-yellow text-on-yellow',
    dot: 'bg-card-yellow',
    soft: 'bg-yellow-soft',
    ink: 'text-yellow-ink',
    pattern: 'text-yellow-ink/7',
  },
  green: {
    solid: 'bg-card-green text-white',
    dot: 'bg-card-green',
    soft: 'bg-green-soft',
    ink: 'text-green-ink',
    pattern: 'text-green-ink/7',
  },
  pink: {
    solid: 'bg-card-pink text-white',
    dot: 'bg-card-pink',
    soft: 'bg-pink-soft',
    ink: 'text-pink-ink',
    pattern: 'text-pink-ink/7',
  },
};

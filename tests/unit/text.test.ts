import { expect, it } from 'vitest';
import ar from '../../src/i18n/ar.json';
import en from '../../src/i18n/en.json';
import exercisesAr from '../../src/i18n/exercises.ar.json';
import exercisesEn from '../../src/i18n/exercises.en.json';
import { exerciseKeys } from '../../src/features/workout/library';

type Text = string | string[] | { [key: string]: Text };

/** Flattens to "tasks.add" style names. Plural forms count as one name. */
function flatten(text: Text, path = ''): Map<string, string> {
  if (typeof text === 'string') return new Map([[path, text]]);
  return new Map(
    Object.entries(text).flatMap(([key, value]) => [
      ...flatten(value, path ? `${path}.${key}` : key),
    ]),
  );
}
const plural = /_(zero|one|two|few|many|other)$/;
const names = (text: Text) =>
  [...new Set([...flatten(text).keys()].map((key) => key.replace(plural, '')))].sort();

it('has every text in both languages', () => {
  expect(names(ar)).toEqual(names(en));
  expect(names(exercisesAr)).toEqual(names(exercisesEn));
  expect(Object.keys(exercisesEn).sort()).toEqual([...exerciseKeys].sort());
});

it('has all six Arabic plural forms', () => {
  const keys = [...flatten(ar).keys()];
  for (const key of keys.filter((name) => name.endsWith('_other'))) {
    for (const form of ['zero', 'one', 'two', 'few', 'many']) {
      expect(keys).toContain(key.replace('_other', `_${form}`));
    }
  }
});

it('leaves nothing empty or untranslated, and fills in the same values', () => {
  const values = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, v]) => v);
  const english = flatten(en);
  for (const [key, text] of flatten(ar)) {
    expect(text.trim(), key).not.toBe('');
    const original = english.get(key);
    if (original === undefined || plural.test(key)) continue;
    expect(/[\u0600-\u06ff]/.test(text), `${key} is not Arabic`).toBe(true);
    expect(values(text).sort(), key).toEqual(values(original).sort());
  }
});

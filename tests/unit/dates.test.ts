import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatDate,
  formatTime,
  formatWeekday,
  isIsoDate,
  localDate,
  monthOf,
  weekday,
  weekOf,
} from '../../src/lib/dates';
import { cleanCode, showCode } from '../../src/lib/invite';

describe('days', () => {
  it('uses the phone’s own calendar, even just after midnight', () => {
    expect(localDate(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('moves across months, years, leap days and clock changes', () => {
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(monthOf('2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('builds weeks from Monday or Sunday', () => {
    expect(weekday('2027-01-03')).toBe(0);
    expect(weekOf('2027-01-03', 1)[0]).toBe('2026-12-28');
    expect(weekOf('2027-01-03', 0)).toEqual([
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
      '2027-01-07',
      '2027-01-08',
      '2027-01-09',
    ]);
  });

  it('recognises real dates only', () => {
    expect(isIsoDate('2027-01-31')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('tomorrow')).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });
});

it('writes dates and times in both languages', () => {
  expect(formatTime('13:30:00', 'en')).toMatch(/^1:30\sPM$/);
  expect(formatTime('00:05', 'en')).toMatch(/^12:05\sAM$/);
  expect(formatTime('13:30', 'ar')).toMatch(/1:30/);
  expect(formatWeekday(0, 'en', 'long')).toBe('Sunday');
  // The Gregorian calendar and Western digits, in Arabic too.
  expect(formatDate('2027-01-31', 'ar')).toMatch(/31 يناير/);
});

it('accepts invite codes however they are typed', () => {
  expect(cleanCode(' abcd-2345 ')).toBe('ABCD2345');
  expect(cleanCode('abcd 2345 extra')).toBe('ABCD2345');
  expect(showCode('ABCD2345')).toBe('ABCD-2345');
});

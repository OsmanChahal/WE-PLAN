import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import type { Language } from '../lib/dates';
import { readStored, writeStored } from '../lib/storage';
import ar from './ar.json';
import en from './en.json';
import exercisesAr from './exercises.ar.json';
import exercisesEn from './exercises.en.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'app';
    resources: { app: typeof en; exercises: typeof exercisesEn };
  }
}

function startLanguage(): Language {
  const stored = readStored('language');
  if (stored === 'en' || stored === 'ar') return stored;
  return navigator.language.startsWith('ar') ? 'ar' : 'en';
}

function applyToPage(language: string): void {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
}

export function startI18n(language = startLanguage()): void {
  void i18next.use(initReactI18next).init({
    lng: language,
    fallbackLng: 'en',
    defaultNS: 'app',
    resources: {
      en: { app: en, exercises: exercisesEn },
      ar: { app: ar, exercises: exercisesAr },
    },
    // React already escapes text.
    interpolation: { escapeValue: false },
  });
  applyToPage(language);
}

export function setLanguage(language: Language): void {
  writeStored('language', language);
  applyToPage(language);
  void i18next.changeLanguage(language);
}

export function useLanguage(): Language {
  return useTranslation().i18n.language === 'ar' ? 'ar' : 'en';
}

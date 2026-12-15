import { en } from './en';
import { ar } from './ar';
import { enEmployee } from './en-employee';
import { arEmployee } from './ar-employee';

export const enExtended = {
  ...en,
  employee: enEmployee,
};

export const arExtended = {
  ...ar,
  employee: arEmployee,
};

export type AppLanguage = 'en' | 'ar';

const LANGUAGE_STORAGE_KEY = 'crm-language';

function resolveInitialLanguage(): AppLanguage {
  if (typeof window !== 'undefined') {
    const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (storedLanguage === 'en' || storedLanguage === 'ar') {
      return storedLanguage;
    }
  }

  // Saudi firm: Arabic is the default for first-time visitors unless the build sets
  // VITE_LANGUAGE_CONTEXT=en. The user's choice is remembered in localStorage.
  const envLanguage = import.meta.env.VITE_LANGUAGE_CONTEXT;
  return envLanguage === 'en' ? 'en' : 'ar';
}

let currentLanguage: AppLanguage = resolveInitialLanguage();

export function getCurrentLanguage(): AppLanguage {
  return currentLanguage;
}

export function setCurrentLanguage(language: AppLanguage): void {
  currentLanguage = language;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  }
}

export function toggleLanguage(): AppLanguage {
  const nextLanguage: AppLanguage = currentLanguage === 'ar' ? 'en' : 'ar';
  setCurrentLanguage(nextLanguage);
  return nextLanguage;
}

export const copy = currentLanguage === 'ar' ? arExtended : enExtended;
export const CURRENT_LANGUAGE = currentLanguage;

/** Pick the English or Arabic version of a short UI string for the current language. */
export function tr(english: string, arabic: string): string {
  return currentLanguage === 'ar' ? arabic : english;
}

/** Switch language and reload so every screen re-renders with the new texts and direction. */
export function switchLanguage(): void {
  toggleLanguage();
  window.location.reload();
}

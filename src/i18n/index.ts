import { createInstance } from 'i18next';

import enAuth from './locales/en/auth.json';
import enCommon from './locales/en/common.json';
import enFloor from './locales/en/floor.json';
import enOnboarding from './locales/en/onboarding.json';
import enReservations from './locales/en/reservations.json';
import enSettings from './locales/en/settings.json';
import enToday from './locales/en/today.json';
import itAuth from './locales/it/auth.json';
import itCommon from './locales/it/common.json';
import itFloor from './locales/it/floor.json';
import itOnboarding from './locales/it/onboarding.json';
import itReservations from './locales/it/reservations.json';
import itSettings from './locales/it/settings.json';
import itToday from './locales/it/today.json';

export type Language = 'it' | 'en';

export const resources = {
  it: {
    common: itCommon,
    auth: itAuth,
    onboarding: itOnboarding,
    today: itToday,
    reservations: itReservations,
    floor: itFloor,
    settings: itSettings,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    onboarding: enOnboarding,
    today: enToday,
    reservations: enReservations,
    floor: enFloor,
    settings: enSettings,
  },
} as const;

const i18n = createInstance();

// Resources are bundled, so init completes synchronously.
void i18n.init({
  resources,
  lng: 'it',
  fallbackLng: 'it',
  defaultNS: 'common',
  ns: Object.keys(resources.it),
  initAsync: false,
  interpolation: { escapeValue: false },
});

export async function setLanguage(lng: Language): Promise<void> {
  await i18n.changeLanguage(lng);
}

export { i18n };
export default i18n;

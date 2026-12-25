import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import es from './locales/es.json';

const SUPPORTED = ['en', 'es'];

function normalize(code: string | null | undefined): string | null {
    if (!code) return null;
    const base = code.toLowerCase().split(/[-_]/)[0];

    return SUPPORTED.includes(base) ? base : null;
}

i18n
    .use(initReactI18next)
    .init({
        resources: { en, es },
        // The host's language arrives asynchronously; start from the browser's
        // so the first paint is never in the wrong language by default.
        lng: normalize(navigator.language) || 'en',
        fallbackLng: 'en',
        interpolation: {
            escapeValue: false
        }
    });

/**
 * The plugin has no language picker: it follows Tintero. Called once at
 * startup; silently keeps the browser language if the host doesn't answer.
 */
export async function syncLanguageFromHost(): Promise<void> {
    try {
        // getSettingsField, not getSettings: the whole settings blob is large
        // and plugin API payloads are capped at 5 MB.
        const code = await window.tintero?.app.getSettingsField('generalSettings.languageIsoCode');
        const hostLang = normalize(typeof code === 'string' ? code : null);

        if (hostLang && hostLang !== i18n.language) {
            await i18n.changeLanguage(hostLang);
        }
    } catch (e) {
        console.warn('Full Focus: could not read the host language', e);
    }
}

export default i18n;

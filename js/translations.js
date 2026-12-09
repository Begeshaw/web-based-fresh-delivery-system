/**
 * Multilingual Translation Manager (English, Afaan Oromo, Amharic)
 * Persists selected language in localStorage and applies translations across the DOM.
 */

const LANG_KEY = 'chiro_fresh_lang';
const SUPPORTED = ['en', 'om', 'am'];
const cache = {};

export function getSavedLanguage() {
    const saved = localStorage.getItem(LANG_KEY);
    return SUPPORTED.includes(saved) ? saved : 'en';
}

export async function loadTranslations(lang = getSavedLanguage()) {
    const safeLang = SUPPORTED.includes(lang) ? lang : 'en';
    if (cache[safeLang]) return cache[safeLang];

    try {
        const res = await fetch(`/locales/${safeLang}.json`);
        if (res.ok) {
            cache[safeLang] = await res.json();
            return cache[safeLang];
        }
    } catch {
        // Fallback to English if offline and requested locale wasn't cached yet
    }

    if (safeLang !== 'en') {
        return loadTranslations('en');
    }
    return {};
}

export function t(key, fallback = '') {
    const lang = getSavedLanguage();
    const dict = cache[lang] || cache.en || {};
    return dict[key] || fallback || key;
}

export function localizedField(row, field = 'name') {
    if (!row) return '';
    const lang = getSavedLanguage();
    if (lang === 'om' && row[`${field}_om`]) return row[`${field}_om`];
    if (lang === 'am' && row[`${field}_am`]) return row[`${field}_am`];
    return row[field] || '';
}

export async function applyLanguage(lang) {
    const safeLang = SUPPORTED.includes(lang) ? lang : 'en';
    localStorage.setItem(LANG_KEY, safeLang);
    document.documentElement.lang = safeLang;

    const dict = await loadTranslations(safeLang);

    document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (dict[key]) el.setAttribute('placeholder', dict[key]);
    });

    document.querySelectorAll('.lang-select').forEach((sel) => {
        sel.value = safeLang;
    });

    window.dispatchEvent(new CustomEvent('chiro:lang-changed', { detail: { lang: safeLang, dict } }));
    return dict;
}

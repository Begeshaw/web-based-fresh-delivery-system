import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const LANG_KEY = 'chiro_fresh_lang';
const SUPPORTED = ['en', 'om', 'am'];
const LanguageContext = createContext(null);
const dictCache = {};

export function LanguageProvider({ children }) {
    const initial = SUPPORTED.includes(localStorage.getItem(LANG_KEY)) ? localStorage.getItem(LANG_KEY) : 'en';
    const [lang, setLangState] = useState(initial);
    const [dict, setDict] = useState({});

    const loadDict = useCallback(async (targetLang) => {
        const safe = SUPPORTED.includes(targetLang) ? targetLang : 'en';
        localStorage.setItem(LANG_KEY, safe);
        document.documentElement.lang = safe;

        if (dictCache[safe]) {
            setDict(dictCache[safe]);
            return;
        }
        try {
            const resp = await fetch(`/locales/${safe}.json`);
            if (resp.ok) {
                const json = await resp.json();
                dictCache[safe] = json;
                setDict(json);
                return;
            }
        } catch {
            // Fallback to English if offline and locale not yet cached
        }
        if (safe !== 'en' && !dictCache.en) {
            const respEn = await fetch('/locales/en.json').catch(() => null);
            if (respEn?.ok) {
                dictCache.en = await respEn.json();
                setDict(dictCache.en);
            }
        }
    }, []);

    useEffect(() => {
        loadDict(lang);
    }, [lang, loadDict]);

    const setLanguage = useCallback((nextLang) => {
        const safe = SUPPORTED.includes(nextLang) ? nextLang : 'en';
        setLangState(safe);
    }, []);

    const t = useCallback((key, fallback = '') => {
        return dict[key] || fallback || key;
    }, [dict]);

    const localizedField = useCallback((row, field = 'name') => {
        if (!row) return '';
        if (lang === 'om' && row[`${field}_om`]) return row[`${field}_om`];
        if (lang === 'am' && row[`${field}_am`]) return row[`${field}_am`];
        return row[field] || '';
    }, [lang]);

    return (
        <LanguageContext.Provider value={{ lang, setLanguage, t, localizedField }}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    return useContext(LanguageContext);
}

import { createI18n } from 'vue-i18n';
import en from './en.js'
import zh from './zh.js'

export const LANGUAGES = [
    { value: 'zh-Hant', label: '繁體中文', mark: '繁' },
    { value: 'zh', label: '简体中文', mark: '简' },
    { value: 'en', label: 'English', mark: 'EN' },
]

export function browserLang() {
    const lang = (navigator.language || '').toLowerCase()
    if (!lang.startsWith('zh')) return 'en'
    return /hant|-(tw|hk|mo)\b/.test(lang) ? 'zh-Hant' : 'zh'
}

const i18n = createI18n({
    legacy: false,
    locale: browserLang(),
    fallbackLocale: 'zh',
    messages: {
        zh,
        en
    },
});

// Traditional Chinese is generated from zh.js (npm run i18n:hant) and only
// downloaded by those who use it.
export async function loadLanguage(lang) {
    if (lang === 'zh-Hant') i18n.global.setLocaleMessage(lang, (await import('./zh-hant.js')).default)
    i18n.global.locale.value = lang
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang
}

export default i18n;

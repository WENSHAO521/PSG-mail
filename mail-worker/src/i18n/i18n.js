import i18next from 'i18next';
import zh from './zh.js'
import zhHant from './zh-hant.js'
import en from './en.js'
import app from '../hono/hono';

const languageOf = header => header === 'zh-Hant' ? header : header?.split('-')[0]

app.use('*', async (c, next) => {
	const lang = languageOf(c.req.header('accept-language'))
	i18next.init({
		lng: lang,
	});
	return await next()
})

const resources = {
	en: {
		translation: en
	},
	zh: {
		translation: zh,
	},
	'zh-Hant': {
		translation: zhHant,
	},
};

i18next.init({
	fallbackLng: 'zh',
	resources,
});

export const t = (key, values) => i18next.t(key, values)

export default i18next;

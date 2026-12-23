// Writes the Traditional Chinese texts of the app and the server from the
// Simplified ones (npm run i18n:hant). Run it after changing a zh.js; fix a
// wrong term here, not in the generated files.
import { readFileSync, writeFileSync } from 'node:fs'
import * as OpenCC from 'opencc-js'

const convert = OpenCC.Converter({ from: 'cn', to: 'twp' })
// Terms OpenCC leaves in mainland usage, or gets wrong for a mail app.
const TERMS = [
    ['郵箱', '信箱'], ['賬號', '帳號'], ['賬戶', '帳戶'], ['登錄', '登入'], ['歸檔', '封存'], ['回覆覆', '回覆'],
    ['回復', '回覆'], ['答復', '答覆'], ['發件人', '寄件人'], ['收件箱', '收件匣'], ['發件箱', '寄件匣'], ['草稿箱', '草稿匣'],
    ['開發送', '開傳送'], ['抄送', '副本'], ['密送', '密件副本'], ['許可權', '權限'], ['分割槽', '分區'], ['字首', '前綴'], ['字尾', '後綴'],
    ['名前綴', '名稱前綴'], ['設備', '裝置'], ['全屏', '全螢幕'], ['的谷歌', '的 Google '], ['谷歌', 'Google '], ['複用', '重複使用'], ['客戶端', '用戶端'],
    ['移動用戶端', '行動用戶端'], ['移動端', '行動裝置'], ['桌面用戶端', '桌面版'], ['桌面端', '桌面版'], ['平臺', '平台'], ['後臺', '後台'], ['一臺', '一台'],
    ['域名', '網域'], ['令牌', '權杖'], ['訪問', '存取'], ['當前', '目前'], ['左匹配', '開頭相符'], ['不匹配', '不相符'], ['匹配', '相符'],
    ['天后', '天後'], ['併為', '並為'], ['併發送', '並傳送'], ['賬單', '帳單'], ['後用戶', '後使用者'], ['封停用戶', '停用使用者'],
    ['通過瀏覽器', '透過瀏覽器'], ['通過 HTTP', '透過 HTTP'], ['垃圾回收站', '垃圾桶'], ['回收站', '垃圾桶'],
    ['發件', '寄件'], ['會話', '對話'], ['屏蔽', '封鎖'], ['遮蔽', '封鎖'], ['擴充套件', '擴充功能'], ['二維碼', 'QR 碼'], ['點選', '點擊'],
]
const toHant = text => TERMS.reduce((out, [from, to]) => out.replaceAll(from, to), convert(text))

for (const dir of ['../src/i18n', '../../mail-worker/src/i18n']) {
    const file = name => new URL(`${dir}/${name}`, import.meta.url)
    writeFileSync(file('zh-hant.js'),
        `// Generated from zh.js by mail-vue/scripts/build-zh-hant.mjs. Do not edit.\n${toHant(readFileSync(file('zh.js'), 'utf8'))}`)
}

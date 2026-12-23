// PSG Mail's own icons, drawn on a 24px grid: a soft 1.6px line, and the
// sakura petal that marks unread mail as the one solid detail where a glyph
// has room for it.

// Strokes (path data) followed by anything already drawn as markup.
const line = (d, extra = '', width = 1.6) =>
    `<g fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${extra}</g>`
// The unread petal, a little fuller than in the lists so it holds at 16px.
const petal = (x, y, s) => {
    const r = (s * 0.8).toFixed(2)
    return `<path fill="currentColor" stroke="none" d="M${x} ${y + s}A${r} ${r} 0 0 1 ${x + s} ${y}A${r} ${r} 0 0 1 ${x} ${y + s}Z"/>`
}
const circle = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`
const rect = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`
const RING = circle(12, 12, 8.5)

// Attachment types: one tinted sheet, a different mark on each. The color
// comes from utils/icon-utils.js.
const SHEET = 'M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8Z'
const file = (d, extra = '') =>
    `<path fill="currentColor" opacity=".16" d="${SHEET}"/>${line(`${SHEET}M14 3v2.5A2.5 2.5 0 0 0 16.5 8H19`)}${line(d, extra, 1.5)}`

const bodies = {
    // Mail
    'mail': line('m4.7 7.2 5.9 4.3a2.4 2.4 0 0 0 2.8 0l5.9-4.3', rect(3.5, 5, 17, 14, 2.8)),
    'mail-off': line('M8 5h9.7a2.8 2.8 0 0 1 2.8 2.8v8.4M16.5 19H6.3a2.8 2.8 0 0 1-2.8-2.8V7.8c0-.8.3-1.5.8-2M13.5 11.4l5.8-4.2M4 4l16 16'),
    'all-mail': line('M6.5 4.5h11M4.7 9.9l5.9 4a2.4 2.4 0 0 0 2.8 0l5.9-4', rect(3.5, 8, 17, 12, 2.8)),
    'inbox': line('m4 13.5 2.1-7a2.6 2.6 0 0 1 2.5-1.9h6.8a2.6 2.6 0 0 1 2.5 1.9l2.1 7V17a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17ZM4 13.5h4.2c.5 1.6 1.9 2.5 3.8 2.5s3.3-.9 3.8-2.5H20', petal(10, 7.7, 4)),
    'send': line('M20.3 3.7 4 9.3c-.9.3-.9 1.5 0 1.8l6.6 2.3 2.3 6.6c.3.9 1.5.9 1.8 0ZM20.3 3.7l-9.7 9.7'),
    'draft': line('M14 3.5H7.5A2.5 2.5 0 0 0 5 6v12a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18V8.5ZM14 3.5V6a2.5 2.5 0 0 0 2.5 2.5H19M8.5 12.5H13', petal(11.7, 13.7, 3.8)),
    'archive': line('M5 9.5V17a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 17V9.5', rect(3.5, 4.5, 17, 5, 1.8) + petal(10, 12.3, 4)),
    'unarchive': line('M5 9.5V17a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 17V9.5M12 17v-4.8M9.7 14.2 12 11.9l2.3 2.3', rect(3.5, 4.5, 17, 5, 1.8)),
    'spam': line('M9.5 3.7h5c.5 0 1 .2 1.4.6l3.8 3.8c.4.4.6.9.6 1.4v5c0 .5-.2 1-.6 1.4l-3.8 3.8c-.4.4-.9.6-1.4.6h-5c-.5 0-1-.2-1.4-.6l-3.8-3.8c-.4-.4-.6-.9-.6-1.4v-5c0-.5.2-1 .6-1.4l3.8-3.8c.4-.4.9-.6 1.4-.6ZM12 8v4.5', petal(10.5, 14.2, 3)),
    'trash': line('M4.5 7h15M9 7V5.6c0-1 .8-1.8 1.8-1.8h2.4c1 0 1.8.8 1.8 1.8V7M6.3 7l.8 11.2a2.4 2.4 0 0 0 2.4 2.3h5a2.4 2.4 0 0 0 2.4-2.3L17.7 7', petal(10, 11.3, 4)),
    'tag': line('M4 6a2 2 0 0 1 2-2h5.3c.6 0 1.1.2 1.5.6l6.7 6.7a2 2 0 0 1 0 2.9l-5.3 5.3a2 2 0 0 1-2.9 0l-6.7-6.7c-.4-.4-.6-.9-.6-1.5Z', petal(7, 7, 3.4)),
    'bookmark': line('M6.5 5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2V20L12 16.2 6.5 20Z', petal(10, 7.5, 4)),
    'star': line('M12 3.8c.3 0 .6.2.8.5l2.1 4.3 4.7.7c.8.1 1.1 1 .5 1.6l-3.4 3.3.8 4.7c.1.8-.7 1.4-1.4 1L12 17.7l-4.1 2.2c-.7.4-1.5-.2-1.4-1l.8-4.7-3.4-3.3c-.6-.6-.3-1.5.5-1.6l4.7-.7 2.1-4.3c.2-.3.5-.5.8-.5Z'),
    'paperclip': line('m19.5 11.3-7.4 7.4a4.7 4.7 0 0 1-6.7-6.7l7.5-7.5a3.1 3.1 0 0 1 4.4 4.4l-7.5 7.5a1.6 1.6 0 0 1-2.2-2.2l6.8-6.8'),
    'reply': line('M9.5 6l-5 5 5 5M4.5 11h8.7c3.8 0 6.3 2.4 6.3 6.5v1'),
    'reply-all': line('M12.5 6l-5 5 5 5M7.3 6.5 2.8 11l4.5 4.5M7.5 11h6.7c3.8 0 6.3 2.4 6.3 6.5v1'),
    'forward': line('M14.5 6l5 5-5 5M19.5 11h-8.7c-3.8 0-6.3 2.4-6.3 6.5v1'),
    'compose': line('M4 20c.8-6.3 4.2-14 15.8-15.5C19.5 11.5 15.5 15.8 8 16M4 20l9-9.5'),
    'edit': line('m5 19 .9-4L15.7 5.2a2.2 2.2 0 0 1 3.1 3.1L9 18.1ZM13.5 19.5h6'),
    'template': line('M8.5 8h7M8.5 12h3', rect(4.5, 3.5, 15, 17, 2.8) + petal(12.3, 13, 4)),
    'block': line('m6.1 6.1 11.8 11.8', RING),

    // People
    'user': line('M4.8 19.8c.5-3.9 3.3-6.1 7.2-6.1s6.7 2.2 7.2 6.1', circle(12, 8, 3.8)),
    'user-plus': line('M3 19.5c.4-3.6 3-5.7 6.5-5.7s6.1 2.1 6.5 5.7M18.8 7.5v6M15.8 10.5h6', circle(9.5, 8, 3.6)),
    'group': line('M2.8 19.3c.3-3.3 2.7-5.3 6-5.3s5.7 2 6 5.3M15.5 4.9a3.3 3.3 0 0 1 0 6.2M17.8 14.5c1.9.7 3.1 2.4 3.4 4.8', circle(8.8, 8, 3.4)),
    'chat': line('M12 4.5c-4.9 0-8.5 3-8.5 7 0 2.1 1 3.9 2.6 5.2L5.5 20l3.7-1.8c.9.2 1.8.3 2.8.3 4.9 0 8.5-3 8.5-7s-3.6-7-8.5-7Z', petal(10, 9.4, 4)),
    'logout': line('M10 4.5H7.5A2.5 2.5 0 0 0 5 7v10a2.5 2.5 0 0 0 2.5 2.5H10M15.5 8l4 4-4 4M19.5 12H10'),
    'lock': line('M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9', rect(5, 10.5, 14, 10, 2.8) + petal(10, 13.5, 4)),
    'key': line('m11 12.7 8.5-8.5M16 7.7l2.8 2.8', circle(8, 15.7, 4.3) + petal(6.5, 14.2, 3)),
    'shield': line('M12 3.5 5 6v5.6c0 4.4 2.8 7.4 7 8.9 4.2-1.5 7-4.5 7-8.9V6Z', petal(9.8, 9.6, 4.4)),

    // Pages and tools
    'settings': line('M4 7h8.5M18 7h2M4 17h2M11.5 17H20', circle(15.2, 7, 2.7) + circle(8.8, 17, 2.7)),
    'system': line('M12.5 7.7h4M12.5 16.3h4', rect(4, 4.4, 16, 6.6, 2.2) + rect(4, 13, 16, 6.6, 2.2) + petal(6.7, 6.2, 3) + petal(6.7, 14.8, 3)),
    'database': line('M5 6.2v11.6c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7V6.2', '<ellipse cx="12" cy="6.2" rx="7" ry="2.7"/>' + petal(10, 12.2, 4)),
    'analytics': line('M4 19.8h16M7.3 16v-3.5M12 16V9M16.7 16V5'),
    'activity': line('M3 12.5h3.7l2.6-7 4.6 13 2.6-6H21'),
    'megaphone': line('M4 10.2v3.6c0 .7.5 1.2 1.2 1.2H8l7 4V5L8 9H5.2c-.7 0-1.2.5-1.2 1.2ZM8 15.2l1 4.3', petal(17.3, 10, 4)),
    'palette': line('M12 3.5a8.5 8.5 0 0 0 0 17c1.5 0 2.1-1 1.8-2.1-.4-1.5.6-2.7 2.1-2.7h1.8c1.8 0 2.8-1.2 2.8-3 0-5.1-3.8-9.2-8.5-9.2Z', petal(7, 9.3, 4) + '<g fill="currentColor" stroke="none"><circle cx="13" cy="7.7" r="1.2"/><circle cx="16.7" cy="10.7" r="1.2"/></g>'),
    'layers': line('m12 4 8.5 4.5L12 13 3.5 8.5ZM3.5 13l8.5 4.5 8.5-4.5'),
    'branch': line('M7 8.2v7.6M7 14c5.5 0 4.5-4.5 7.8-4.5', circle(7, 6, 2.2) + circle(7, 18, 2.2) + circle(17, 9.5, 2.2)),
    'sparkles': line('M10.3 4.5c.7 4.2 2.3 5.8 6.5 6.5-4.2.7-5.8 2.3-6.5 6.5-.7-4.2-2.3-5.8-6.5-6.5 4.2-.7 5.8-2.3 6.5-6.5Z', petal(15.8, 15.3, 4.6)),
    'globe': line('M3.5 12h17M12 3.5c2.5 2.4 3.8 5.3 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.3-3.8-8.5S9.5 5.9 12 3.5Z', RING),
    'clock': line('M12 7.3V12l3.2 2', RING),
    'bell': line('M6.2 10.3a5.8 5.8 0 0 1 11.6 0v3c0 .6.2 1.2.5 1.7l.8 1.2c.4.6 0 1.3-.7 1.3H5.6c-.7 0-1.1-.7-.7-1.3l.8-1.2c.3-.5.5-1.1.5-1.7Z', petal(10.3, 18.8, 3.4)),
    'search': line('m15.7 15.7 4.5 4.5', circle(10.8, 10.8, 6.8)),
    'file-search': line('M18.5 11V8.5l-5-5h-6A2.5 2.5 0 0 0 5 6v12a2.5 2.5 0 0 0 2.5 2.5H10M13.5 3.5V6A2.5 2.5 0 0 0 16 8.5h2.5M17.6 18.1l2.4 2.4', circle(15, 15.5, 3.4)),
    'filter': line('M4.8 5h14.4c.7 0 1 .8.6 1.3L14.5 12v5.2L9.5 20v-8L4.2 6.3C3.8 5.8 4.1 5 4.8 5Z'),
    'sort': line('M4.5 7h11M4.5 12h7.5M4.5 17h4M18 8.5V17M15.4 14.7l2.6 2.6 2.6-2.6'),
    'refresh': line('M19.5 12a7.5 7.5 0 1 1-2.2-5.3l2.2 2.2M19.7 4.3v4.6h-4.6'),
    'eye': line('M3 12c2-4 5.2-6.2 9-6.2s7 2.2 9 6.2c-2 4-5.2 6.2-9 6.2S5 16 3 12Z', petal(9.7, 9.7, 4.6)),
    'copy': line('M5.5 15A2.6 2.6 0 0 1 4 12.6v-6A2.6 2.6 0 0 1 6.6 4h6A2.6 2.6 0 0 1 15 5.5', rect(9, 9, 11, 11, 2.6)),
    'printer': line('M7.5 8.5v-4h9v4M7.5 16.5H6A2.5 2.5 0 0 1 3.5 14v-3A2.5 2.5 0 0 1 6 8.5h12a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1-2.5 2.5h-1.5', rect(7.5, 13.3, 9, 6.4, 1.4)),
    'camera': line('M3.5 10A2.5 2.5 0 0 1 6 7.5h1.4l1.3-2h6.6l1.3 2H18a2.5 2.5 0 0 1 2.5 2.5v6.5A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5Z', circle(12, 12.9, 3.2)),
    'gallery': line('m4.2 16.8 4.2-4.1a1.6 1.6 0 0 1 2.2 0l6.1 6.3', rect(3.5, 4.5, 17, 15, 2.8) + petal(13.7, 7.7, 3.8)),
    'keyboard': line('M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8.5 14.2h7', rect(3, 6, 18, 12, 2.8)),
    'cursor': line('M5.3 4.2 18.7 9c.7.3.7 1.2 0 1.5l-5.5 2.2-2.2 5.5c-.3.7-1.2.7-1.5 0L4.2 5.3c-.2-.7.4-1.3 1.1-1.1Z'),
    'eraser': line('m14.7 4.9 4.4 4.4a2 2 0 0 1 0 2.8L12 19.2H8.3l-3.4-3.4a2 2 0 0 1 0-2.8l7-8.1a2 2 0 0 1 2.8 0ZM8.7 9l6.7 6.7M15.5 19.2H20'),
    'clear-format': line('M5.5 7V5h11v2M11 5 9 18.5M6.5 18.5h5M15 14.5l5 5M20 14.5l-5 5'),
    'download': line('M12 4v10.5M7.5 10.5 12 15l4.5-4.5M5 19.5h14'),
    'cloud-upload': line('M7.2 17.3a4.2 4.2 0 0 1-.4-8.3 5.4 5.4 0 0 1 10.5.9 3.8 3.8 0 0 1 .2 7.4M12 20v-7.5M9.4 14.8l2.6-2.6 2.6 2.6'),

    // Controls
    'more': `<g>${petal(3.2, 9.8, 4.4)}${petal(9.8, 9.8, 4.4)}${petal(16.4, 9.8, 4.4)}</g>`,
    'menu': line('M4.5 7h15M4.5 12h15M4.5 17h9'),
    'list': line('M10 6.5h9.5M10 12h9.5M10 17.5h9.5', petal(4, 4.8, 3.4) + petal(4, 10.3, 3.4) + petal(4, 15.8, 3.4)),
    'check': line('m5 12.8 4.4 4.4L19 7.4', '', 1.9),
    'close': line('m6 6 12 12M18 6 6 18'),
    'add-circle': line('M12 8.2v7.6M8.2 12h7.6', RING),
    'close-circle': line('m9.3 9.3 5.4 5.4M14.7 9.3l-5.4 5.4', RING),
    'check-circle': line('m8.3 12.3 2.6 2.6 4.8-5.2', RING),
    'info-circle': line('M12 11.2v5', RING + petal(10.6, 6.7, 2.8)),
    'warning': line('M10.3 4.9a2 2 0 0 1 3.4 0l7 11.9a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3ZM12 9.2v4', petal(10.5, 14.7, 3)),
    'chevron-left': line('M14.5 6l-6 6 6 6'),
    'chevron-right': line('m9.5 6 6 6-6 6'),
    'chevron-down': line('m6 9.5 6 6 6-6'),
    'minimize': line('M5.5 18.5h13'),
    'maximize': line('', rect(5, 5, 14, 14, 2.8)),
    'restore': line('M4.5 9.5v7.4a2.6 2.6 0 0 0 2.6 2.6h7.4', rect(8.5, 4.5, 11, 11, 2.6)),
    'sun': line('M12 3v1.7M12 19.3V21M3 12h1.7M19.3 12H21M5.6 5.6l1.2 1.2M17.2 17.2l1.2 1.2M5.6 18.4l1.2-1.2M17.2 6.8l1.2-1.2', circle(12, 12, 4)),
    'moon': line('M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2Z', petal(15.2, 4.8, 3.6)),

    // Three petals taking turns
    'loading': `<g>${[3.2, 9.8, 16.4].map((x, i) => petal(x, 9.8, 4.4).replace('/>',
        `><animate attributeName="opacity" values="1;.25;1" dur="1.1s" begin="${-0.75 + i * 0.18}s" repeatCount="indefinite"/></path>`)).join('')}</g>`,

    // Attachments
    'file': file('M8.5 13h7M8.5 16.5h4'),
    'file-doc': file('m8.3 12 1.6 5.5 2.1-4.8 2.1 4.8 1.6-5.5'),
    'file-sheet': file('M8.3 14.8h7.4M12 12v5.6', rect(8.3, 12, 7.4, 5.6, 1)),
    'file-slides': file('M12 12a2.9 2.9 0 1 0 2.9 2.9H12Z'),
    'file-pdf': file('M9.5 17.8v-6h2.7a1.9 1.9 0 0 1 0 3.8H9.5'),
    'file-image': file('m8 17.5 2.6-2.7 1.8 1.6 1.3-1.2 2.3 2.3', petal(12.8, 10.7, 2.8)),
    'file-video': file('M10.2 12.2v5l4.3-2.5Z'),
    'file-audio': file('M11.3 16.3v-4.8l3.7-.7v4.8', circle(10, 16.3, 1.3) + circle(13.7, 15.6, 1.3)),
    'file-zip': file('M10.5 3.5v2M10.5 8v2M10.5 12.5v1.5', rect(9, 14.3, 3, 3.6, 1.2)),
}

export default {
    prefix: 'psg',
    width: 24,
    height: 24,
    icons: Object.fromEntries(Object.entries(bodies).map(([name, body]) => [name, { body }])),
}

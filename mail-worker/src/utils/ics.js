// The small part of iCalendar (RFC 5545 / iTIP RFC 5546) a mail client needs:
// read the event out of an invitation and write the REPLY to it.

// Outlook writes Windows zone names. The common ones; anything else falls back
// to the offset in the file's own VTIMEZONE.
const WINDOWS_ZONES = {
	'China Standard Time': 'Asia/Shanghai', 'Taipei Standard Time': 'Asia/Taipei',
	'Singapore Standard Time': 'Asia/Singapore', 'Tokyo Standard Time': 'Asia/Tokyo',
	'Korea Standard Time': 'Asia/Seoul', 'SE Asia Standard Time': 'Asia/Bangkok',
	'India Standard Time': 'Asia/Kolkata', 'Arabian Standard Time': 'Asia/Dubai',
	'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland',
	'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik',
	'W. Europe Standard Time': 'Europe/Berlin', 'Central Europe Standard Time': 'Europe/Budapest',
	'Romance Standard Time': 'Europe/Paris', 'Central European Standard Time': 'Europe/Warsaw',
	'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev',
	'GTB Standard Time': 'Europe/Bucharest', 'Turkey Standard Time': 'Europe/Istanbul',
	'Israel Standard Time': 'Asia/Jerusalem', 'Russian Standard Time': 'Europe/Moscow',
	'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago',
	'Mountain Standard Time': 'America/Denver', 'US Mountain Standard Time': 'America/Phoenix',
	'Pacific Standard Time': 'America/Los_Angeles', 'Alaskan Standard Time': 'America/Anchorage',
	'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax',
	'E. South America Standard Time': 'America/Sao_Paulo', 'South Africa Standard Time': 'Africa/Johannesburg',
	'UTC': 'UTC',
};

function parseLine(line) {
	// NAME;PARAM=value;PARAM="quoted:value":VALUE
	let quoted = false, colon = -1;
	for (let i = 0; i < line.length; i++) {
		if (line[i] === '"') quoted = !quoted;
		else if (line[i] === ':' && !quoted) { colon = i; break; }
	}
	if (colon < 0) return null;
	const [name, ...rest] = line.slice(0, colon).match(/(?:[^;"]|"[^"]*")+/g) || [''];
	const params = {};
	for (const item of rest) {
		const eq = item.indexOf('=');
		if (eq > 0) params[item.slice(0, eq).toUpperCase()] = item.slice(eq + 1).replace(/^"|"$/g, '');
	}
	return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

// Nested components as { name, props, children }.
function parseTree(text) {
	const lines = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
	const root = { name: '', props: [], children: [] };
	const stack = [root];
	for (const line of lines) {
		const prop = parseLine(line);
		if (!prop) continue;
		const top = stack[stack.length - 1];
		if (prop.name === 'BEGIN') {
			const node = { name: prop.value.trim().toUpperCase(), props: [], children: [] };
			top.children.push(node);
			stack.push(node);
		} else if (prop.name === 'END') {
			if (stack.length > 1) stack.pop();
		} else {
			top.props.push(prop);
		}
	}
	return root;
}

const get = (node, name) => node?.props.find(p => p.name === name);
const unescape = value => String(value ?? '').replace(/\\([nN,;\\])/g, (_, ch) => /n/i.test(ch) ? '\n' : ch).trim();
const mailOf = value => String(value ?? '').trim().replace(/^mailto:/i, '');

function zoneOffset(zone, utcMs) {
	const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
		timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
		hour: 'numeric', minute: 'numeric', second: 'numeric',
	}).formatToParts(new Date(utcMs)).map(p => [p.type, Number(p.value)]));
	return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - utcMs;
}

function localToUtc(localMs, tzid, calendar) {
	const zone = WINDOWS_ZONES[tzid] || tzid;
	try {
		// Twice, so a time next to a daylight-saving change uses its own offset.
		let utc = localMs - zoneOffset(zone, localMs);
		utc = localMs - zoneOffset(zone, utc);
		return utc;
	} catch {
		const vtz = calendar.children.find(n => n.name === 'VTIMEZONE' && get(n, 'TZID')?.value === tzid);
		const offset = get(vtz?.children.find(n => n.name === 'STANDARD'), 'TZOFFSETTO')?.value;
		const m = /^([+-])(\d{2})(\d{2})/.exec(offset || '');
		if (!m) return null;
		return localMs - (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60000;
	}
}

// { at: epoch ms } for a moment, { date: 'YYYY-MM-DD' } for an all-day value,
// { local: 'YYYY-MM-DDTHH:mm' } for a floating time with no usable zone.
function parseDate(prop, calendar) {
	const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(prop?.value.trim() || '');
	if (!m) return null;
	if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}` };
	const ms = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6] || 0);
	if (m[7]) return { at: ms };
	const at = prop.params.TZID ? localToUtc(ms, prop.params.TZID, calendar) : null;
	return at == null ? { local: `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` } : { at };
}

function durationMs(value) {
	const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value || '');
	if (!m) return 0;
	const [w, d, h, min, s] = m.slice(1).map(n => Number(n || 0));
	return ((((w * 7 + d) * 24 + h) * 60 + min) * 60 + s) * 1000;
}

function firstEvent(text) {
	const calendar = parseTree(text).children.find(n => n.name === 'VCALENDAR');
	const events = calendar?.children.filter(n => n.name === 'VEVENT') || [];
	// The series itself, when the file also carries changed single dates.
	const event = events.find(n => !get(n, 'RECURRENCE-ID')) || events[0];
	return event ? { calendar, event } : null;
}

export function parseInvite(text) {
	const found = firstEvent(text);
	if (!found) return null;
	const { calendar, event } = found;
	const start = parseDate(get(event, 'DTSTART'), calendar);
	if (!start) return null;
	let end = parseDate(get(event, 'DTEND'), calendar);
	if (!end && start.at) {
		const ms = durationMs(get(event, 'DURATION')?.value.trim());
		if (ms) end = { at: start.at + ms };
	}
	const organizer = get(event, 'ORGANIZER');
	return {
		method: (get(calendar, 'METHOD')?.value || '').trim().toUpperCase(),
		summary: unescape(get(event, 'SUMMARY')?.value).slice(0, 300),
		location: unescape(get(event, 'LOCATION')?.value).slice(0, 500),
		cancelled: (get(event, 'STATUS')?.value || '').trim().toUpperCase() === 'CANCELLED',
		repeats: (/FREQ=([A-Z]+)/.exec(get(event, 'RRULE')?.value || '') || [])[1] || '',
		start, end,
		organizer: organizer ? { email: mailOf(organizer.value), name: organizer.params.CN || '' } : null,
		attendees: event.props.filter(p => p.name === 'ATTENDEE').slice(0, 100).map(p => ({
			email: mailOf(p.value), name: p.params.CN || '', status: (p.params.PARTSTAT || 'NEEDS-ACTION').toUpperCase(),
		})),
	};
}

// Lines longer than 75 octets are folded; a character is never split.
function fold(line) {
	const enc = new TextEncoder();
	const out = [];
	let current = '', size = 0;
	for (const ch of line) {
		const n = enc.encode(ch).length;
		if (size + n > 74) { out.push(current); current = ' '; size = 1; }
		current += ch;
		size += n;
	}
	return [...out, current].join('\r\n');
}

const rawLine = prop => {
	const params = Object.entries(prop.params).map(([k, v]) => `;${k}=${/[:;,]/.test(v) ? `"${v}"` : v}`).join('');
	return `${prop.name}${params}:${prop.value}`;
};

// The iTIP answer. It must repeat the invitation's UID, SEQUENCE, times and
// organizer exactly as received, or the organizer's calendar can't match it.
export function buildInviteReply(text, attendeeEmail, status, now = new Date()) {
	const { calendar, event } = firstEvent(text);
	const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
	const copy = ['UID', 'SEQUENCE', 'RECURRENCE-ID', 'DTSTART', 'DTEND', 'DURATION', 'SUMMARY', 'LOCATION', 'ORGANIZER']
		.map(name => get(event, name)).filter(Boolean).map(rawLine);
	// Zones named by the copied times have to be defined in the file again.
	const zones = calendar.children.filter(n => n.name === 'VTIMEZONE');
	const writeNode = node => [`BEGIN:${node.name}`, ...node.props.map(rawLine), ...node.children.flatMap(writeNode), `END:${node.name}`];
	return [
		'BEGIN:VCALENDAR', 'PRODID:-//PSG Mail//EN', 'VERSION:2.0', 'METHOD:REPLY',
		...zones.flatMap(writeNode),
		'BEGIN:VEVENT', ...copy, `DTSTAMP:${stamp}`,
		`ATTENDEE;PARTSTAT=${status}:mailto:${attendeeEmail}`,
		'END:VEVENT', 'END:VCALENDAR',
	].map(fold).join('\r\n') + '\r\n';
}

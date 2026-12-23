// TOTP (RFC 6238): SHA-1, 6 digits, 30 seconds, the parameters every
// authenticator app supports.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP_SECONDS = 30;

export function base32Encode(bytes) {
	let bits = 0, value = 0, out = '';
	for (const byte of bytes) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			out += ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
		value &= (1 << bits) - 1;
	}
	if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
	return out;
}

export function base32Decode(str) {
	const out = [];
	let bits = 0, value = 0;
	for (const ch of String(str).toUpperCase().replace(/[\s=]/g, '')) {
		const index = ALPHABET.indexOf(ch);
		if (index < 0) throw new Error('invalid base32');
		value = (value << 5) | index;
		bits += 5;
		if (bits >= 8) {
			out.push((value >>> (bits - 8)) & 255);
			bits -= 8;
		}
		value &= (1 << bits) - 1;
	}
	return new Uint8Array(out);
}

export async function totpAt(secret, step) {
	const key = await crypto.subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
	const msg = new DataView(new ArrayBuffer(8));
	msg.setUint32(0, Math.floor(step / 2 ** 32));
	msg.setUint32(4, step >>> 0);
	const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg.buffer));
	const offset = mac[19] & 15;
	const code = ((mac[offset] & 127) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
	return String(code % 1e6).padStart(6, '0');
}

// The step the code belongs to, one step of clock drift either way; null when
// it is wrong or not newer than the last step already used.
export async function matchTotp(secret, code, lastStep = 0, now = Date.now()) {
	const current = Math.floor(now / 1000 / STEP_SECONDS);
	for (const step of [current, current - 1, current + 1]) {
		if (step > lastStep && await totpAt(secret, step) === code) return step;
	}
	return null;
}

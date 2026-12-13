/*
 * Lyrics markup parser (pure).
 *
 * Syntax:
 *   [Section]      -> section header
 *   {$t:12.5}      -> timestamp, seconds or m:ss
 *   {$t:1:05.5}    -> timestamp, minutes:seconds
 *   anything else  -> plain text
 *
 * The parser returns tokens; the DOM layer (lyrics.js) turns them into spans.
 */

function parseTimeStamp(raw) {
	if (!raw.includes(':')) return Number(raw);
	const parts = raw.split(':');
	return Number(parts[0]) * 60 + Number(parts[1]);
}

export function parseLyrics(src) {
	const tokens = [];
	let i = 0;
	let prev = 0;
	let mode = null;

	const pushText = (end) => {
		tokens.push({ type: 'text', text: src.slice(prev, end) });
	};

	while (i < src.length) {
		if (mode === null && src.startsWith('{$t:', i)) {
			pushText(i);
			mode = 'time';
			prev = i + 4;
			i += 4;
		} else if (mode === 'time' && src[i] === '}') {
			const raw = src.slice(prev, i);
			tokens.push({ type: 'time', text: raw, time: parseTimeStamp(raw) });
			mode = null;
			prev = i + 1;
			i += 1;
		} else if (mode === null && src[i] === '[') {
			pushText(i);
			mode = 'sect';
			prev = i + 1;
			i += 1;
		} else if (mode === 'sect' && src[i] === ']') {
			tokens.push({ type: 'sect', text: src.slice(prev, i) });
			mode = null;
			prev = i + 1;
			i += 1;
		} else {
			i += 1;
		}
	}
    pushText(src.length);
	return tokens;
}

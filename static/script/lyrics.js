/* DOM layer for lyrics: parse the markup and mount spans for auto-scroll. */
import { parseLyrics } from './lyrics-parser.js';
import { el } from './dom.js';
import { ui } from './state.js';

export function loadLyrics(text) {
	const tokens = parseLyrics(text);
	const frag = document.createDocumentFragment();
	ui.lyricTimes = [];

	for (const token of tokens) {
		const span = document.createElement('span');
		span.classList.add(token.type);
		span.textContent = token.text;
		if (token.type === 'time') {
			ui.lyricTimes.push([token.time, span]);
		}
		frag.appendChild(span);
	}

	el.textLyrics.innerHTML = '';
	el.textLyrics.appendChild(frag);
	ui.lastLyricTime = 0;
	ui.lastLyricItem = 0;
}

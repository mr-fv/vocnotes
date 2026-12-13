/* Keyboard shortcuts (ignored while typing in a field). */
import { S } from './state.js';
import { el } from './dom.js';
import { play, pause, seek, pos } from './audio.js';

window.addEventListener('keydown', e => {
	if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
	if (e.code === 'Space') {
		e.preventDefault();
		if (!e.repeat) S.playing ? pause() : play();
	}
	if (e.code === 'ArrowLeft') { e.preventDefault(); seek(pos() - 2); }
	if (e.code === 'ArrowRight') { e.preventDefault(); seek(pos() + 2); }
	if (e.code === 'Escape') {
		const menu = el.boxMenu;
		if (menu) {
			menu.classList.remove('open');
			menu.removeAttribute('mode');
		}
	}
});

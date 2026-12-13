/* UI state and small view helpers (settings-backed toggles, meters, range). */
import { S, ui } from './state.js';
import { el, chips, rngFill, $ } from './dom.js';
import { settings } from './store.js';
import { pos, setVolume } from './audio.js';
import { syncTheme, renderRangeBar, computeRange, scrollLyrics } from './render.js';
import { clamp, num, fmt } from './util.js';
import { midiName, m2f } from './music.js';
import { C_MUS, C_REF } from './config.js';

export function updUI() {
	const p = pos();

	el.boxTimeNow.textContent = fmt(p);
	if (!ui.dragSeek) {
		el.rngSeek.value = Math.min(p, el.rngSeek.max || 0);
		rngFill(el.rngSeek);
	}
	if (S.voiced && isFinite(S.dispMidi) && isFinite(S.freq)) {
		el.boxNoteName.textContent = midiName(S.dispMidi);
		const refHz = m2f(Math.round(S.dispMidi));
		el.boxNoteRef.textContent = (isFinite(refHz) ? refHz.toFixed(0) : '—') + ' Hz';
		el.boxHzVal.textContent = num(S.freq, 1);
		if (isFinite(S.cents)) {
			el.boxCentsVal.textContent = (S.cents > 0 ? '+' : '') + S.cents.toFixed(1);
			el.boxCentsVal.className = (Math.abs(S.cents) <= 10 ? 'good' : Math.abs(S.cents) <= 25 ? 'mid' : 'bad');
			el.boxCentsMark.style.left = clamp(50 + S.cents, 1, 99) + '%';
		} else {
			el.boxCentsVal.textContent = '—';
		}
	} else {
		el.boxNoteName.textContent = '—';
		el.boxNoteRef.textContent = '';
		el.boxHzVal.textContent = '—';
		el.boxCentsVal.textContent = '—';
	}

	const db = isFinite(S.dbfs) && S.micOn ? S.dbfs : -99;
	el.boxDBVal.textContent = db < -60 ? '−∞' : num(db, 1);
	el.boxDBFill.style.width = clamp((db + 60) / 60 * 100, 0, 100) + '%';
	ui.peakDb = Math.max(ui.peakDb - 0.25, db);
	el.boxDBPeak.style.left = clamp((ui.peakDb + 60) / 60 * 100, 0, 100) + '%';
	if (++ui.rangeTick % 30 === 0) computeRange();
	if (S.lyrics.lyrAutoscroll) scrollLyrics(p);
}

export function changeVolume(which, val) {
	val = clamp(Math.round(Number(val) || 0), 0, 100);
	const rng = which === C_MUS ? el.rngMusVol : el.rngRefVol;
	const label = which === C_MUS ? el.boxMusVolVal : el.boxRefVolVal;
	setVolume(which, val);
	label.textContent = val + '%';
	rngFill(rng, val);
	const settingName = which === C_MUS ? 'volMUS' : 'volREF';
	settings.set(settingName, val);
}

export function toggleLyrics(state = false) {
	const open = !!state;
	el.boxLyrics.classList.toggle('open', open);
	el.btnLyrics.classList.toggle('open', open);
	settings.set('lyricsOpen', open);
}

export function toggleInd(id, state = false) {
	const cb = $('[data-ind=' + id + ']');
	if (cb) cb.checked = state;
	const panel = document.getElementById(id);
	if (panel) panel.style.display = state ? '' : 'none';
	settings.set(id, state);
}

export function toggleTrk(id, state = false) {
	const cb = $('[data-trk=' + id + ']');
	if (cb) cb.checked = state;
	S.show[id] = state;
	if (chips[id]) chips[id].classList.toggle('off', !state);
	settings.set(id, state);
}

export function toggleLyr(id, state = false) {
	const cb = $('[data-lyr=' + id + ']');
	if (cb) cb.checked = state;
	S.lyrics[id] = state;
	settings.set(id, state);
}

export function applyTheme(theme) {
	theme = (theme === 'light') ? 'light' : 'dark';
	document.documentElement.setAttribute('data-theme', theme);
	settings.set('data-theme', theme);
	syncTheme();
	renderRangeBar();
	if (el.btnThemeToggle) el.btnThemeToggle.classList.toggle('on', theme === 'light');
}

export function changeLyrSize(val) {
	val = clamp(Math.round(Number(val) || 14), 6, 72);
	el.textLyrics.style.fontSize = val + 'pt';
	el.inpLyrSize.value = val;
	settings.set('lyrSize', val);
}

export function setLyrWidth(val) {
	el.boxLyrics.style.setProperty('--w', val + 'px');
	settings.set('lyrWidth', val);
}

export function resetRange() {
	S.rangeNotes.length = 0;
	computeRange();
}

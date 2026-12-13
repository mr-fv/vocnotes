/* Browser self-test: runs on every load and fails loudly if the note table broke. */
import { NOTES, midiName, f2m, m2f } from './music.js';
import { parseLyrics } from './lyrics-parser.js';

export function runSelfTest() {
	const checks = [
		['12 notes', NOTES.length === 12],
		['midiName(60) = C4', midiName(60) === NOTES[0] + '4'],
		['midiName(59) = B3', midiName(59) === NOTES[11] + '3'],
		['midiName(56) = G♯3', midiName(56) === NOTES[8] + '3'],
		['midiName(58) = A♯3', midiName(58) === NOTES[10] + '3'],
		['f2m(246.94) = 59', Math.round(f2m(246.94)) === 59],
		['f2m(233.08) = 58', Math.round(f2m(233.08)) === 58],
		['m2f(69) = 440 Hz', Math.abs(m2f(69) - 440) < 1e-9],
		['lyrics timestamp', parseLyrics('a{$t:1:05}b')[1].time === 65]
	];
	const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
	if (failed.length) {
		throw new Error('Self-test failed: ' + failed.join(', '));
	}
}

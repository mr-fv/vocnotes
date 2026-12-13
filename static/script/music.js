/* Musical helpers: pure functions shared by the UI, tests and the renderer. */
import { clamp } from './util.js';

export const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/* semitone numbers of the white piano keys (C, D, E, F, G, A, B) */
export const WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11];

export const VOICES = [
	['Bass', 40, 64],
	['Baritone', 43, 67],
	['Tenor', 48, 72],
	['Contralto', 53, 77],
	['Mezzo-soprano', 57, 81],
	['Soprano', 60, 84]
];

export function midiName(m) {
	if (!isFinite(m) || NOTES.length !== 12) return '—';
	const r = Math.round(m);
	const name = NOTES[((r % 12) + 12) % 12];
	const oct = Math.floor(r / 12) - 1;
	if (typeof name !== 'string' || !isFinite(oct)) return '—';
	return name + oct;
}

export const f2m = f => 69 + 12 * Math.log2(f / 440);
export const m2f = m => 440 * Math.pow(2, (m - 69) / 12);

export const RLO = 36;
export const RHI = 96;
export const RSPAN = RHI - RLO;
export const rPct = m => clamp((m - RLO) / RSPAN * 100, 0, 100);

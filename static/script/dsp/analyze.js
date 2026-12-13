/*
 * Reference-track pitch analysis.
 *
 * Implemented as a generator so the same code can run:
 *  - inside a Worker: the worker drains the generator and posts progress;
 *  - on the main thread (fallback): the caller awaits between chunks.
 */
import { pitchNSDF } from './pitch.js';
import { median3 } from '../util.js';

const CHUNK = 300;

export function* analyzePitchTrack(samples, rate, frame, hop) {
	const frames = Math.max(0, Math.floor((samples.length - frame) / hop) + 1);
	const out = new Float32Array(frames);
	let i = 0;

	while (i < frames) {
		const end = Math.min(i + CHUNK, frames);
		for (; i < end; i++) {
			const seg = samples.subarray(i * hop, i * hop + frame);
			const r = pitchNSDF(seg, rate, 0.004, 70, 1000, 0.4);
			out[i] = ((r.c || 0) > 0.45 && isFinite(r.f) && r.f > 0) ? r.f : 0;
		}
		yield { done: i, total: frames };
	}

	const sm = new Float32Array(frames);
	for (let k = 0; k < frames; k++) {
		const a = out[k - 1];
		const b = out[k];
		const c = out[k + 1];
		sm[k] = (b > 0 && a > 0 && c > 0) ? median3(a, b, c) : b;
	}
	return sm;
}

/*
 * Reference-track analysis worker.
 *
 * Receives a mono Float32Array (12 kHz), drains the analysis generator and
 * posts progress + the finished pitch track back to the main thread.
 */
import { analyzePitchTrack } from '../script/dsp/analyze.js';

self.onmessage = (e) => {
	const { samples, rate, frame, hop } = e.data || {};
	try {
		const it = analyzePitchTrack(samples, rate, frame, hop);
		let step = it.next();
		while (!step.done) {
			self.postMessage({ type: 'progress', done: step.value.done, total: step.value.total });
			step = it.next();
		}
		self.postMessage({ type: 'done', pitch: step.value }, [step.value.buffer]);
	} catch (err) {
		self.postMessage({ type: 'error', message: String((err && err.message) || err) });
	}
};

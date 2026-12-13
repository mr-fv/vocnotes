/*
 * AudioWorklet pitch detector.
 *
 * Runs on the audio thread with a fixed 512-sample hop, so the detector cadence
 * is independent of display refresh. The main thread only receives the result.
 */
import { pitchNSDF } from '../script/dsp/pitch.js';

const FRAME = 2048;
const HOP = 512;

class PitchProcessor extends AudioWorkletProcessor {
        constructor() {
                super();
                this.frame = new Float32Array(FRAME);
                this.filled = 0;
                this.rate = sampleRate;
                /* Preallocate the NSDF buffer: the audio thread must not allocate per hop. */
                this.ns = new Float32Array(Math.min(FRAME - 2, Math.floor(this.rate / 55)) + 1);
                this.port.postMessage({ type: 'ready', sampleRate: this.rate });
        }

        process(inputs) {
                const input = inputs[0];
                if (!input || input.length === 0) return true;
                const ch = input[0];

                let i = 0;
                while (i < ch.length) {
                        const n = Math.min(ch.length - i, FRAME - this.filled);
                        this.frame.set(ch.subarray(i, i + n), this.filled);
                        this.filled += n;
                        i += n;

                        if (this.filled >= FRAME) {
                                const r = pitchNSDF(this.frame, this.rate, 0.001, 55, 1200, 0.25, this.ns);
                                this.port.postMessage({ type: 'pitch', f: r.f, rms: r.rms, c: r.c || 0 });
                                this.frame.copyWithin(0, HOP);
                                this.filled = FRAME - HOP;
                        }
                }
                return true;
        }
}

registerProcessor('pitch-processor', PitchProcessor);

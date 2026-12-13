/*
 * Normalized square difference function (NSDF) pitch detector.
 *
 * Pure and allocation-light: it is imported by the AudioWorklet, the analysis
 * Worker and the Node test runner, so it must not touch the DOM.
 */
import { clamp } from '../util.js';

export function pitchNSDF(td, sr, minRms, fLo, fHi, minConf, scratch = null) {
        const n = td.length; let e = 0;
        for (let i = 0; i < n; i++) { const v = td[i]; e += v * v }
        const rms = Math.sqrt(e / n);
        if (!(rms >= minRms)) return { f: 0, rms: 0 };
        const lagMin = Math.max(2, Math.floor(sr / fHi)), lagMax = Math.min(n - 2, Math.floor(sr / fLo));
        if (lagMax <= lagMin) return { f: 0, rms };
        const ns = (scratch && scratch.length > lagMax) ? scratch : new Float32Array(lagMax + 1);
        let gmax = 0;
        /* Start at lag 1: the initial decay lobe of the NSDF must be visible so it
         * can be skipped below. Without this, low notes lock onto the first lobe and
         * report an octave (or worse) too high. */
        for (let L = 1; L <= lagMax; L++) {
                let ac = 0, m = 0;
                for (let i = 0, j = L; j < n; i++, j++) { const a = td[i], b = td[j]; ac += a * b; m += a * a + b * b }
                const v = m > 0 ? 2 * ac / m : 0; ns[L] = v; if (v > gmax) gmax = v;
        }
        if (!(gmax >= minConf)) return { f: 0, rms };
        /* Skip the decaying lobe around lag 0; the first real period peak follows. */
        let L = 1; while (L <= lagMax && ns[L] > 0) L++;
        while (L <= lagMax && ns[L] <= 0) L++;
        /* Enforce fHi: lags below lagMin are above the requested range. */
        if (L < lagMin) L = lagMin;
        let pick = -1;
        while (L <= lagMax && pick < 0) {
                let sm = -1, sl = L;
                while (L <= lagMax && ns[L] > 0) { if (ns[L] > sm) { sm = ns[L]; sl = L } L++ }
                if (sm >= 0.85 * gmax) pick = sl;
                if (L > lagMax) break;
                while (L <= lagMax && ns[L] <= 0) L++;
        }
        if (pick < 0) return { f: 0, rms };
        const a = pick > 1 ? ns[pick - 1] : ns[pick], b = ns[pick], c = pick < lagMax ? ns[pick + 1] : ns[pick];
        const den = a + c - 2 * b; let sh = den ? 0.5 * (a - c) / den : 0; sh = clamp(sh, -1, 1);
        const f = sr / (pick + sh);
        if (!(isFinite(f) && f >= 30 && f <= 2500 && f <= fHi + 1)) return { f: 0, rms };
        return { f, rms, c: gmax };
}

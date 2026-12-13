/*
 * Canvas rendering.
 *
 * - The chart and the spectrum are redrawn every frame because they move.
 * - Track peaks are static per track/theme/size, so they are rendered once into
 *   an offscreen canvas and blitted with drawImage (see peakLayer()).
 */
import { S, ui, audioState, renderCache } from './state.js';
import { el } from './dom.js';
import { TAU, clamp, fmt, drawLine } from './util.js';
import { NOTES, WHITE_KEYS, VOICES, RLO, RHI, RSPAN, rPct, f2m, midiName } from './music.js';
import { duration, pos } from './audio.js';
import { fontFamily } from './config.js';

const DPR = window.devicePixelRatio || 1;
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* 2D contexts are stable; cache them like the original bundle did. */
const gChart = el.cvChart.getContext('2d');
const gStrip = el.cvStrip.getContext('2d');
const gSpec = el.cvSpec.getContext('2d');

/* Theme palette read from CSS custom properties (kept in one object). */
export const theme = {};

export function syncTheme() {
        theme.orange = cssVar('--cv-orange');
        theme.amber = cssVar('--cv-amber');
        theme.amber85 = cssVar('--cv-amber85');
        theme.mint = cssVar('--cv-mint');
        theme.mintLight = cssVar('--cv-mint-light');
        theme.coral = cssVar('--cv-coral');
        theme.coral00 = cssVar('--cv-coral00');
        theme.coral14 = cssVar('--cv-coral14');
        theme.specFill = cssVar('--cv-spec-fill');
        theme.specStroke = cssVar('--cv-spec-stroke');
        theme.specWhite = cssVar('--cv-spec-white');
        theme.strokeBrown = cssVar('--cv-stroke-c');
        theme.stroke13 = cssVar('--cv-stroke-white-key');
        theme.stroke05 = cssVar('--cv-stroke-black-key');
        theme.stripMint06 = cssVar('--cv-strip-played');
        theme.stripBlue5 = cssVar('--cv-strip-mus');
        theme.stripAmber5 = cssVar('--cv-strip-ref');
        theme.stripTick = cssVar('--cv-strip-tick');
        theme.keyWhite = cssVar('--cv-key-white');
        theme.keyBlack = cssVar('--cv-key-black');
        theme.glowTrack = parseFloat(cssVar('--cv-glow-track')) || 0;
        theme.glowCursor = parseFloat(cssVar('--cv-glow-cursor')) || 0;
}

/* ═══════════ canvases ═══════════ */

export function fit(cv) {
        const w = cv.clientWidth;
        const h = cv.clientHeight;
        cv.width = Math.max(60, w * DPR);
        cv.height = Math.max(40, h * DPR);
        cv._w = w;
        cv._h = h;
}

export function initCanvases() {
        [el.cvChart, el.cvStrip, el.cvSpec].forEach(cv => {
                fit(cv);
                new ResizeObserver(() => fit(cv)).observe(cv);
        });
}

export function getFont(size, weight = null) {
        const w = weight === null ? '' : weight + ' ';
        return w + size + 'px ' + fontFamily;
}

/* ═══════════ chart ═══════════ */

const liveT = (q, now) => q.tr != null ? q.tr : S.offset - (now - q.wall);

export function drawPitchTrack(g, pts, color, width) {
        const n = pts.length; if (!n) return;
        const spike = new Uint8Array(n);

        for (let i = 1; i < n - 1; i++) {
                const a = pts[i - 1];
                const b = pts[i];
                const c = pts[i + 1];
                if (b.t - a.t > 0.2 || c.t - b.t > 0.2) continue;
                const d1 = Math.abs(b.m - a.m);
                const d2 = Math.abs(c.m - b.m);
                const d3 = Math.abs(c.m - a.m);
                if (d1 > 4 && d2 > 4 && d3 <= 4) { spike[i] = 1; }
        }
        g.strokeStyle = color;
        g.lineWidth = width;
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.shadowColor = color;
        g.shadowBlur = theme.glowTrack;
        g.beginPath();
        let prev = null;

        for (let i = 0; i < n; i++) {
                if (spike[i]) { prev = null; continue; }
                const p = pts[i];
                const cont = prev && (p.t - prev.t) <= 0.2 && Math.abs(p.m - prev.m) <= 4;
                if (cont) { g.lineTo(p.x, p.y); }
                else { g.moveTo(p.x, p.y); }
                prev = p;
        }
        g.stroke();
        g.fillStyle = color;
        g.globalAlpha = .8;
        for (let i = 0; i < n; i++) {
                if (spike[i]) {
                        g.beginPath();
                        g.arc(pts[i].x, pts[i].y, 2.3, 0, TAU);
                        g.fill();
                }
        }
        g.globalAlpha = 1;
        g.shadowBlur = 0;
}

export function drawChart() {
        const g = gChart;
        const W = el.cvChart._w;
        const H = el.cvChart._h;
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        g.clearRect(0, 0, W, H);
        const p = pos();
        const win = S.view.win;
        const d = duration();
        const nowW = performance.now() / 1000;
        let t1 = S.playing ? p + win * 0.35 : p + win * 0.5;
        let t0 = t1 - win;

        if (S.playing && d > 0 && t1 > d + win * 0.15) {
                t1 = d + win * 0.15;
                t0 = t1 - win
        }
        S.t0 = t0;
        S.t1 = t1;

        if (!isFinite(S.view.tLo) || !isFinite(S.view.tHi)) { S.view.tLo = 48; S.view.tHi = 77; }

        let lo = Infinity, hi = -Infinity;
        if (S.show.ref && S.refPitch) {
                const i0 = Math.max(0, Math.floor(t0 / S.refStep));
                const i1 = Math.min(S.refPitch.length - 1, Math.ceil(t1 / S.refStep));
                for (let i = i0; i <= i1; i++) {
                        const f = S.refPitch[i];
                        if (f > 0) {
                                const m = f2m(f);
                                if (isFinite(m)) {
                                        if (m < lo) lo = m;
                                        if (m > hi) hi = m
                                }
                        }
                }
        }
        if (S.show.mic) for (const q of S.live) {
                if (!isFinite(q.m)) continue;
                const t = liveT(q, nowW);
                if (t >= t0 && t <= t1) {
                        if (q.m < lo) lo = q.m;
                        if (q.m > hi) hi = q.m;
                }
        }

        let TL = 48;
        let TH = 77;
        if (isFinite(lo) && isFinite(hi)) {
                TL = lo - 2.5;
                TH = hi + 2.5;
                if (TH - TL < 14) {
                        const c = (TL + TH) / 2;
                        TL = c - 7;
                        TH = c + 7;
                }
        }
        if (!S.view.init) {
                S.view.tLo = TL;
                S.view.tHi = TH;
                S.view.init = true;
        }
        S.view.tLo += (TL - S.view.tLo) * 0.06;
        S.view.tHi += (TH - S.view.tHi) * 0.06;

        const PADL = 46;
        const x0 = PADL;
        const pw = W - PADL - 8;
        S.geo = { x0, pw };
        const x = t => x0 + (t - t0) / (t1 - t0) * pw;
        const y = m => H - 8 - (m - S.view.tLo) / (S.view.tHi - S.view.tLo) * (H - 16);

        const whites = WHITE_KEYS;
        g.textAlign = 'right';
        g.textBaseline = 'middle';

        for (let m = Math.floor(S.view.tLo); m <= Math.ceil(S.view.tHi); m++) {
                const pc = ((m % 12) + 12) % 12;
                const Y = y(m);
                if (!isFinite(Y)) continue;
                const isC = pc === 0;
                g.strokeStyle = isC ? theme.strokeBrown : whites.includes(pc) ? theme.stroke13 : theme.stroke05;
                g.lineWidth = isC ? 1.4 : 1;
                drawLine(g, x0, Y, W - 8, Y);
                if (isC) {
                        g.fillStyle = theme.amber85;
                        g.font = getFont(10, 600);
                        g.fillText(NOTES[0] + (Math.floor(m / 12) - 1), x0 - 6, Y);
                }
        }

        if (S.show.ref && S.refPitch) {
                const pts = [];
                const i0 = Math.max(0, Math.floor(t0 / S.refStep));
                const i1 = Math.min(S.refPitch.length - 1, Math.ceil(t1 / S.refStep));
                for (let i = i0; i <= i1; i++) {
                        const f = S.refPitch[i];
                        if (f > 0) {
                                const m = f2m(f); if (isFinite(m)) {
                                        const t = i * S.refStep;
                                        pts.push({ t, m, x: x(t), y: y(m) });
                                }
                        }
                }
                drawPitchTrack(g, pts, theme.amber, 2.2);
        }

        if (S.show.mic && S.live.length) {
                const pts = [];
                for (const q of S.live) {
                        if (!isFinite(q.m)) continue;
                        const t = liveT(q, nowW);
                        if (t < t0 - 1 || t > t1 + 1) continue;
                        pts.push({ t, m: q.m, x: x(t), y: y(q.m) });
                }
                drawPitchTrack(g, pts, theme.mint, 2.6);
                if (S.voiced && isFinite(S.dispMidi)) {
                        const cx = x(p);
                        if (isFinite(cx) && cx >= x0) {
                                g.fillStyle = theme.mintLight;
                                g.shadowColor = theme.mint;
                                g.shadowBlur = theme.glowTrack ? 16 : 0;
                                g.beginPath();
                                g.arc(cx, y(S.dispMidi), 4.5, 0, TAU);
                                g.fill();
                                g.shadowBlur = 0;
                        }
                }
        }
        const px = x(p);
        if (isFinite(px) && px >= x0) {
                const gr = g.createLinearGradient(px - 14, 0, px, 0);
                gr.addColorStop(0, theme.coral00);
                gr.addColorStop(1, theme.coral14);
                g.fillStyle = gr;
                g.fillRect(px - 14, 0, 14, H);
                g.strokeStyle = theme.coral;
                g.lineWidth = 1.6;
                g.shadowColor = theme.coral;
                g.shadowBlur = theme.glowCursor;
                drawLine(g, px, 0, px, H);
                g.shadowBlur = 0;
                g.fillStyle = theme.coral;
                g.beginPath();
                g.moveTo(px - 5, 0);
                g.lineTo(px + 5, 0);
                g.lineTo(px, 7);
                g.closePath();
                g.fill();
        }
}

/* ═══════════ a strip of tracks ═══════════ */

function drawPeaks(g, pk, W, H, color) {
        g.fillStyle = color;
        const n = pk.length;
        for (let i = 0; i < n; i++) {
                const h = pk[i] * H * 0.85;
                g.fillRect(i * W / n, (H - h) / 2, Math.max(1, W / n - 0.6), h);
        }
}

/**
 * Peaks are static between loads, theme changes and resizes. Render them once
 * at device-pixel resolution into an OffscreenCanvas (with a <canvas> fallback)
 * and reuse the bitmap on every animation frame.
 */
function peakLayer(key, pk, W, H, color) {
        const w = Math.max(1, Math.round(W * DPR));
        const h = Math.max(1, Math.round(H * DPR));
        let layer = renderCache.peaks.get(key);
        if (layer && layer.w === w && layer.h === h && layer.color === color && layer.pk === pk) {
                return layer.canvas;
        }

        let canvas;
        if (typeof OffscreenCanvas !== 'undefined') {
                canvas = new OffscreenCanvas(w, h);
        } else {
                canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
        }
        const g = canvas.getContext('2d');
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        drawPeaks(g, pk, W, H, color);

        layer = { canvas, w, h, color, pk };
        renderCache.peaks.set(key, layer);
        return canvas;
}

function niceStep(raw) {
        for (const o of [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120]) { if (o >= raw) { return o; } }
        return 300;
}

export function drawStrip() {
        const g = gStrip;
        const W = el.cvStrip._w;
        const H = el.cvStrip._h;
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        g.clearRect(0, 0, W, H);
        const D = duration();
        if (!D) {
                g.fillStyle = theme.specFill;
                g.font = getFont(11);
                g.textAlign = 'center';
                g.fillText('Load a track to see the timeline', W / 2, H / 2);
                return;
        }

        const x = t => t / D * W;
        g.fillStyle = theme.stripMint06;
        g.fillRect(0, 0, clamp(x(pos()), 0, W), H);
        if (S.show.music && S.peaksM) {
                g.drawImage(peakLayer('music', S.peaksM, W, H, theme.stripBlue5), 0, 0, W, H);
        }
        if (S.show.ref && S.peaksR) {
                g.drawImage(peakLayer('ref', S.peaksR, W, H, theme.stripAmber5), 0, 0, W, H);
        }

        const step = niceStep(D / 8);
        g.font = getFont(9);
        for (let t = 0, i = 0; t <= D; t += step, i++) {
                const X = x(t);
                g.fillStyle = theme.stripTick;
                g.fillRect(X, H - 10, 1, 10);
                if (i % 2 === 0) {
                        g.fillStyle = theme.specFill;
                        g.textAlign = 'left';
                        g.fillText(fmt(t).split('.')[0], X + 3, 10);
                }
        }
        g.fillStyle = theme.coral;
        g.fillRect(clamp(x(pos()) - 1, 0, W - 2), 0, 2, H);
}

/* ═══════════ spectrum ═══════════ */

export function drawSpec() {
        if (el.specPanel.style.display === 'none') return;
        const g = gSpec;
        const W = el.cvSpec._w;
        const H = el.cvSpec._h;
        g.setTransform(DPR, 0, 0, DPR, 0, 0);
        g.clearRect(0, 0, W, H);
        const fmin = 60;
        const fmax = 10000;
        const fx = f => Math.log(f / fmin) / Math.log(fmax / fmin) * W;
        g.font = getFont(9);
        g.textAlign = 'center';

        for (const f of [100, 250, 500, 1000, 2000, 4000, 8000]) {
                const X = fx(f);
                g.strokeStyle = theme.specStroke;
                drawLine(g, X, 0, X, H - 12);
                g.fillStyle = theme.specFill;
                g.fillText(f >= 1000 ? (f / 1000) + 'k' : f + '', X, H - 3);
        }

        if (!audioState.analyser) {
                g.fillStyle = theme.specFill;
                g.font = getFont(12);
                g.fillText('Turn on the microphone', W / 2, H / 2 - 6);
                return;
        }

        const bins = 90;
        const bw = W / bins;
        const nyq = audioState.ctx.sampleRate / 2;

        if (renderCache.specPeaks.length !== bins) { renderCache.specPeaks = new Float32Array(bins); }
        const fd = audioState.fdBuf;
        const binHz = nyq / fd.length;
        for (let i = 0; i < bins; i++) {
                // Log-spaced bars: take the max FFT bin covered by the bar,
                // otherwise high-frequency bars sample a single arbitrary bin.
                const fA = fmin * Math.pow(fmax / fmin, i / bins);
                const fB = fmin * Math.pow(fmax / fmin, (i + 1) / bins);
                const b0 = Math.min(fd.length - 1, Math.floor(fA / binHz));
                const b1 = Math.min(fd.length, Math.max(b0 + 1, Math.ceil(fB / binHz)));
                let raw = 0;
                for (let b = b0; b < b1; b++) { if (fd[b] > raw) { raw = fd[b]; } }
                const v = raw / 255;
                const h = Math.pow(v, 1.35) * (H - 16);

                g.fillStyle = v > 0.75 ? theme.orange : v > 0.45 ? theme.amber : theme.mint;
                g.globalAlpha = .9;
                g.fillRect(i * bw + 1, H - 12 - h, bw - 2, h);
                g.globalAlpha = 1;

                if (h > renderCache.specPeaks[i]) { renderCache.specPeaks[i] = h; }
                else { renderCache.specPeaks[i] = Math.max(0, renderCache.specPeaks[i] - 0.7); }

                g.fillStyle = theme.specWhite;
                g.fillRect(i * bw + 1, H - 12 - renderCache.specPeaks[i] - 2, bw - 2, 2);
        }
}

/* ═══════════ right panel: vocal range ═══════════ */

export function renderRangeBar() {
        const stops = [];
        for (let m = RLO; m < RHI; m++) {
                const a = ((m - RLO) / RSPAN * 100).toFixed(2);
                const b = ((m + 1 - RLO) / RSPAN * 100).toFixed(2);
                stops.push((WHITE_KEYS.includes(m % 12) ? theme.keyWhite : theme.keyBlack) + ' ' + a + '% ' + b + '%');
        }
        el.boxRangeBar.style.backgroundImage = 'linear-gradient(90deg,' + stops.join(',') + ')';
}

export function initRangeTicks() {
        for (let m = 48; m <= RHI; m += 12) {
                const p = ((m - RLO) / RSPAN * 100);
                const i = document.createElement('i');
                i.style.left = p + '%';
                el.boxRangeTicks.appendChild(i);
                const s = document.createElement('span');
                s.textContent = NOTES[0] + (m / 12 - 1);
                s.style.left = p + '%';
                if (m === RHI) { s.style.transform = 'translateX(-100%)'; }
                el.boxRangeTicks.appendChild(s);
        }
}

export function computeRange() {
        const A = S.rangeNotes.filter(isFinite);
        if (A.length < 40) {
                el.boxRangeName.textContent = 'little data';
                el.boxRangeZone.style.display = 'none';
                el.boxRzLo.style.display = 'none';
                el.boxRzHi.style.display = 'none';
                el.boxRangeEmpty.style.display = 'flex';
                el.boxRangeEmpty.textContent = 'notes collected: ' + A.length + ' / 40';
                el.boxRangeInfo.textContent = '';
                return;
        }

        const s = [...A].sort((a, b) => a - b);
        const lo = Math.round(s[Math.floor(0.05 * s.length)]);
        const hi = Math.round(s[Math.floor(0.95 * s.length)]);
        let best = '—';
        let bs = -1;
        for (const [name, l, h] of VOICES) {
                const o = Math.max(0, Math.min(hi, h) - Math.max(lo, l));
                const u = Math.max(hi, h) - Math.min(lo, l);
                if (u > 0 && o / u > bs) { bs = o / u; best = name; }
        }

        el.boxRangeName.textContent = '≈ ' + best;
        const loP = rPct(lo);
        const hiP = rPct(hi);
        el.boxRangeEmpty.style.display = 'none';
        el.boxRangeZone.style.display = 'block';
        el.boxRangeZone.style.left = loP + '%';
        el.boxRangeZone.style.width = Math.max(1.5, hiP - loP) + '%';
        el.boxRzLo.style.display = 'block';
        el.boxRzHi.style.display = 'block';
        el.boxRzLo.style.left = loP + '%';
        el.boxRzHi.style.left = hiP + '%';
        el.boxRzLo.textContent = midiName(lo);
        el.boxRzHi.textContent = midiName(hi);
        el.boxRangeInfo.textContent = 'notes in the measure: ' + A.length + ' · the estimate is approximate';
}

/* ═══════════ lyrics auto-scroll ═══════════ */

export function scrollLyrics(pos) {
        if (pos === ui.lastLyricTime || ui.lyricTimes.length === 0) { return; }
        let i = pos > ui.lastLyricTime ? ui.lastLyricItem : 0;
        let last = i;
        for (i; i < ui.lyricTimes.length; i++) {
                if (pos >= ui.lyricTimes[i][0]) { last = i; }
                else { break; }
        }
        ui.lastLyricTime = pos;
        ui.lastLyricItem = last;
        const rect = ui.lyricTimes[last][1].getBoundingClientRect();
        const cr = el.textLyrics.getBoundingClientRect();
        const d = rect.top - cr.top;
        const p = el.textLyrics.scrollTop + d - (el.textLyrics.clientHeight * 0.25);
        el.textLyrics.scrollTo({
                top: p,
                behavior: 'smooth'
        });
}

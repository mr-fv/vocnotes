/*
 * Web Audio: transport, file loading, reference analysis and live microphone.
 *
 * Pitch detection runs in an AudioWorklet on the audio thread (stable cadence,
 * no main-thread NSDF cost). The reference track is analysed in a Web Worker.
 * Both paths keep a main-thread fallback for browsers without the feature.
 */
import {
        C_MUS, C_REF, LIVE_MIN_RMS, LIVE_CONF,
        REF_RATE, REF_FRAME, REF_HOP
} from './config.js';
import { S, audioState } from './state.js';
import { el, setStatus, rngFill } from './dom.js';
import { settings } from './store.js';
import { pitchNSDF } from './dsp/pitch.js';
import { analyzePitchTrack } from './dsp/analyze.js';
import { loadLyrics } from './lyrics.js';
import { fmt, median } from './util.js';
import { f2m, m2f } from './music.js';

/* ═══════════ audio graph ═══════════ */

export const duration = () => Math.max(S.musicBuf ? S.musicBuf.duration : 0, S.refBuf ? S.refBuf.duration : 0);
export const pos = () => S.playing ? S.offset + (audioState.ctx.currentTime - S.anchor) : S.offset;

export function ensureAudio() {
        if (!audioState.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) throw new Error('Web Audio API is not supported');
                audioState.ctx = new AC();
                audioState.musicGain = audioState.ctx.createGain();
                audioState.refGain = audioState.ctx.createGain();
                audioState.musicGain.gain.value = (Number(settings.get('volMUS')) || 0) / 100;
                audioState.refGain.gain.value = (Number(settings.get('volREF')) || 0) / 100;
                audioState.musicGain.connect(audioState.ctx.destination);
                audioState.refGain.connect(audioState.ctx.destination);
        }
        if (audioState.ctx.state === 'suspended') audioState.ctx.resume();
}

export function setVolume(which, val) {
        if (which === C_MUS) { if (audioState.musicGain) audioState.musicGain.gain.value = val / 100; }
        else { if (audioState.refGain) audioState.refGain.gain.value = val / 100; }
}

function stopSources() {
        [audioState.srcM, audioState.srcR].forEach(s => {
                if (s) {
                        try { s.stop() }
                        catch (e) { }
                }
        });
        audioState.srcM = audioState.srcR = null;
}

function startSources() {
        if (S.musicBuf && S.offset < S.musicBuf.duration) {
                audioState.srcM = audioState.ctx.createBufferSource();
                audioState.srcM.buffer = S.musicBuf;
                audioState.srcM.connect(audioState.musicGain);
                audioState.srcM.start(0, S.offset);
        }
        if (S.refBuf && S.offset < S.refBuf.duration) {
                audioState.srcR = audioState.ctx.createBufferSource();
                audioState.srcR.buffer = S.refBuf;
                audioState.srcR.connect(audioState.refGain);
                audioState.srcR.start(0, S.offset);
        }
}

export function play() {
        ensureAudio();
        if (S.playing) return;

        const d = duration();
        if (d > 0 && S.offset >= d - 0.02) S.offset = 0;

        const now = performance.now() / 1000;
        for (const q of S.live) { if (q.tr == null) { q.tr = S.offset - (now - q.wall); } }
        if (S.offset <= 0.001) { S.live.length = 0; }
        else { S.live = S.live.filter(q => q.tr < S.offset); }
        S.anchor = audioState.ctx.currentTime;
        S.playing = true;
        startSources();
        updPlayBtn();
}

export function pause() {
        if (!S.playing) return;
        S.offset = pos();
        stopSources();
        S.playing = false;
        updPlayBtn();
}

export function seek(t) {
        t = Math.max(0, t);
        const d = duration();
        if (d > 0) t = Math.min(t, d);
        S.offset = t;
        S.live.length = 0;
        if (S.playing) {
                stopSources();
                S.anchor = audioState.ctx.currentTime;
                startSources();
        }
        rngFill(el.rngSeek);
}

function updPlayBtn() {
        el.btnPlay.classList.toggle('fa-pause', S.playing);
        el.btnPlay.classList.toggle('fa-play', !S.playing);
        el.btnPlay.classList.toggle('on', S.playing);
}

/* ═══════════ uploading files ═══════════ */

async function loadMp3AsFile(url, fileName = null) {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to load ' + url);
        const blob = await response.blob();
        const name = fileName !== null ? fileName : (url.split('/').pop() || 'audio.mp3');
        return new File([blob], name, { type: blob.type || 'audio/mpeg' });
}

export async function loadPlaylistTrack(key) {
        try {
                setStatus(el.boxFileStatus, 'Loading “' + key + '”…');
                const playlistUrl = name => new URL('../playlist/' + name, import.meta.url).href;
                const track = await fetch(playlistUrl(key + '.json')).then(response => {
                        if (!response.ok) throw new Error('HTTP ' + response.status);
                        return response.json();
                });
                const MUS_FILE = await loadMp3AsFile(playlistUrl(track.music), key + ' [music]');
                await loadAudio(C_MUS, MUS_FILE);
                const VOC_FILE = await loadMp3AsFile(playlistUrl(track.vocal), key + ' [vocals]');
                await loadAudio(C_REF, VOC_FILE);
                if (track.lyrics !== null) { loadLyrics(track.lyrics); }
                setStatus(el.boxFileStatus, 'Loaded: ' + key);
        } catch (e) {
                console.error('[VOCNOTES] playlist load failed:', e);
                setStatus(el.boxFileStatus, 'Playlist track “' + key + '” could not be loaded');
        }
}

function peaksOf(buf, n = 1400) {
        const d = buf.getChannelData(0);
        const p = new Float32Array(n);
        const sp = Math.floor(d.length / n) || 1;
        for (let i = 0; i < n; i++) {
                let m = 0;
                const a = i * sp;
                const b = Math.min(d.length, a + sp);
                const st = Math.max(1, sp >> 7);
                for (let j = a; j < b; j += st) {
                        const v = Math.abs(d[j]);
                        if (isFinite(v) && v > m) { m = v; }
                }
                p[i] = m;
        }
        return p;
}

function updateDur() {
        const d = duration();
        el.boxTimeDur.textContent = fmt(d);
        if (d > 0) { el.rngSeek.disabled = false; el.rngSeek.max = d; }
        else { el.rngSeek.disabled = true; }
}

export async function loadAudio(which, file) {
        ensureAudio();

        const status_box = which === C_MUS ? el.boxLoadMusStatus : el.boxLoadRefStatus;
        const box = which === C_MUS ? el.btnLoadMusic : el.btnLoadRef;

        setStatus(status_box, `Decoding...`);
        try {
                const buf = await audioState.ctx.decodeAudioData(await file.arrayBuffer());
                if (which === C_MUS) {
                        S.musicBuf = buf;
                        S.peaksM = peaksOf(buf);
                } else {
                        S.refBuf = buf;
                        S.peaksR = peaksOf(buf);
                        setStatus(status_box, 'The reference is loaded, height analysis...');
                        const ok = await analyzeRef(buf);
                        if (!ok) {
                                updateDur();
                                box.classList.remove('loaded');
                                setStatus(status_box, file.name + ' — pitch analysis failed');
                                return;
                        }
                }
                updateDur();
        } catch (e) {
                console.error('[VOCNOTES] decode failed:', e);
                setStatus(status_box, 'The file could not be decoded');
                box.classList.remove('loaded');
                return;
        }
        setStatus(status_box, file.name);
        box.classList.add('loaded');
}

/* ═══════════ reference analysis (Web Worker) ═══════════ */

let refWorker = null;

function getRefWorker() {
        if (refWorker) return refWorker;
        refWorker = new Worker(new URL('../worker/analyze-ref-worker.js', import.meta.url), { type: 'module' });
        return refWorker;
}

async function renderMono(buf, rate) {
        const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(buf.duration * rate)), rate);
        const src = off.createBufferSource();
        src.buffer = buf;
        src.connect(off.destination);
        src.start();
        const rend = await off.startRendering();
        const d = rend.getChannelData(0);
        for (let i = 0; i < d.length; i++) { if (!isFinite(d[i])) d[i] = 0; }
        return d;
}

function analyzeInWorker(samples, rate, frame, hop, onProgress) {
        return new Promise((resolve, reject) => {
                let worker;
                try { worker = getRefWorker(); }
                catch (e) { reject(e); return; }

                const cleanup = () => {
                        worker.removeEventListener('message', onMessage);
                        worker.removeEventListener('error', onError);
                };
                const onMessage = (e) => {
                        const msg = e.data || {};
                        if (msg.type === 'progress') {
                                onProgress(Math.round(msg.done / msg.total * 100));
                        } else if (msg.type === 'done') {
                                cleanup();
                                resolve(msg.pitch);
                        } else if (msg.type === 'error') {
                                cleanup();
                                reject(new Error(msg.message || 'reference analysis failed'));
                        }
                };
                const onError = (e) => {
                        cleanup();
                        reject(new Error(e.message || 'reference worker failed'));
                };

                worker.addEventListener('message', onMessage);
                worker.addEventListener('error', onError);
                try {
                        worker.postMessage({ samples, rate, frame, hop }, [samples.buffer]);
                } catch (e) {
                        cleanup();
                        reject(e);
                }
        });
}

async function analyzeInline(samples, rate, frame, hop, onProgress) {
        const it = analyzePitchTrack(samples, rate, frame, hop);
        let step = it.next();
        while (!step.done) {
                onProgress(Math.round(step.value.done / step.value.total * 100));
                await new Promise(resolve => setTimeout(resolve, 0));
                step = it.next();
        }
        return step.value;
}

export async function analyzeRef(buf) {
        S.refPitch = null;
        try {
                const d = await renderMono(buf, REF_RATE);
                let pitch;
                try {
                        pitch = await analyzeInWorker(d, REF_RATE, REF_FRAME, REF_HOP,
                                p => setStatus(el.boxLoadRefStatus, 'Reference: analysis ' + p + '%'));
                } catch (err) {
                        console.warn('[VOCNOTES] worker analysis failed, falling back to the main thread:', err);
                        /* The worker transfer detached d; re-render if needed. */
                        const again = d.length ? d : await renderMono(buf, REF_RATE);
                        pitch = await analyzeInline(again, REF_RATE, REF_FRAME, REF_HOP,
                                p => setStatus(el.boxLoadRefStatus, 'Reference: analysis ' + p + '%'));
                }
                S.refPitch = pitch;
                S.refStep = REF_HOP / REF_RATE;
                return true;
        } catch (e) {
                console.error('[VOCNOTES] reference analysis failed:', e);
                setStatus(el.boxLoadRefStatus, 'Reference analysis error');
                return false;
        }
}

/* ═══════════ microphone ═══════════ */

async function initPitchWorklet(src) {
        const ctx = audioState.ctx;
        if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
        try {
                if (!audioState.workletModuleLoaded) {
                        await ctx.audioWorklet.addModule(new URL('../worklet/pitch-processor.js', import.meta.url));
                        audioState.workletModuleLoaded = true;
                }
                const node = new AudioWorkletNode(ctx, 'pitch-processor', {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        outputChannelCount: [1]
                });
                node.port.onmessage = (e) => {
                        if (!audioState.worklet) return;
                        const msg = e.data || {};
                        if (msg.type === 'pitch') {
                                audioState.pitch = msg;
                                audioState.pitchAt = performance.now();
                                /* The worklet may resume after a slow start; switch back to it. */
                                audioState.workletMode = true;
                        }
                };
                node.port.onmessageerror = () => { audioState.workletMode = false; };
                src.connect(node);
                /* Keep the node in the rendering graph: an output-less worklet may be
                 * suspended as idle. A zero-gain sink keeps the audio thread pulling it. */
                const sink = ctx.createGain();
                sink.gain.value = 0;
                node.connect(sink);
                sink.connect(ctx.destination);
                audioState.worklet = node;
                audioState.workletSink = sink;
                audioState.workletStartedAt = performance.now();
                audioState.pitchAt = audioState.workletStartedAt;
                return true;
        } catch (e) {
                console.warn('[VOCNOTES] AudioWorklet is unavailable, using AnalyserNode polling:', e);
                return false;
        }
}

export async function ensureMic() {
        if (audioState.micStream) return true;
        ensureAudio();
        try {
                /*
                 * Measurement-grade capture:
                 *  - noiseSuppression and autoGainControl stay off: both reshape the
                 *    spectrum and the absolute level this app measures;
                 *  - echoCancellation stays on: it removes the playback bleed without
                 *    colouring the voice, which is the domain-correct trade-off for a
                 *    trainer that plays a reference track while listening.
                 */
                audioState.micStream = await navigator.mediaDevices.getUserMedia({
                        audio: {
                                echoCancellation: true,
                                noiseSuppression: false,
                                autoGainControl: false
                        }
                });
        } catch (e) {
                throw new Error('No access to the microphone.');
        }

        const src = audioState.ctx.createMediaStreamSource(audioState.micStream);
        const analyser = audioState.ctx.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.5;
        src.connect(analyser);
        audioState.analyser = analyser;
        audioState.tdBuf = new Float32Array(analyser.fftSize);
        audioState.fdBuf = new Uint8Array(analyser.frequencyBinCount);
        S.micOn = true;

        audioState.workletMode = await initPitchWorklet(src);
        if (!audioState.workletMode) {
                console.warn('[VOCNOTES] AudioWorklet unavailable, pitch detection uses AnalyserNode polling');
        }
        return true;
}

export function stopMic() {
        if (audioState.worklet) {
                try { audioState.worklet.port.close(); audioState.worklet.disconnect(); } catch (e) { }
        }
        if (audioState.workletSink) {
                try { audioState.workletSink.disconnect(); } catch (e) { }
        }
        audioState.worklet = null;
        audioState.workletSink = null;
        audioState.workletMode = false;
        audioState.workletStartedAt = 0;
        audioState.pitch = null;
        audioState.pitchAt = 0;
        if (audioState.micStream) audioState.micStream.getTracks().forEach(t => t.stop());
        audioState.micStream = null;
        audioState.analyser = null;
        audioState.tdBuf = null;
        audioState.fdBuf = null;
        audioState.hist.length = 0;
        S.micOn = false;
        S.voiced = false;
        S.dbfs = -99;
        S.lastMidi = 0;
}

function applyPitch(r) {
        S.dbfs = (isFinite(r.rms) && r.rms > 1e-6) ? 20 * Math.log10(r.rms) : -99;

        if (isFinite(r.f) && r.f >= 50 && r.f <= 1200) {
                const m = f2m(r.f);
                if (isFinite(m)) {
                        audioState.hist.push(m);
                        if (audioState.hist.length > 5) { audioState.hist.shift(); }

                        const mm = median(audioState.hist);
                        if (isFinite(mm) && Math.abs(mm - m) < 3) {
                                S.voiced = true;
                                S.freq = r.f;
                                S.dispMidi = mm;
                                S.cents = 1200 * Math.log2(r.f / m2f(Math.round(mm)));

                                if (isFinite(S.cents) && (!S.lastMidi || Math.abs(mm - S.lastMidi) < 2)) {
                                        S.rangeNotes.push(mm);
                                        if (S.rangeNotes.length > 40000) { S.rangeNotes.splice(0, 10000); }
                                }
                                S.lastMidi = mm;
                                S.live.push({ wall: performance.now() / 1000, tr: S.playing ? pos() : null, m: mm });
                        } else {
                                S.voiced = false;
                        }
                } else {
                        S.voiced = false;
                }
        } else {
                S.voiced = false;
                audioState.hist.length = 0;
                S.lastMidi = 0;
        }

        const nowW = performance.now() / 1000;
        let cut = 0;
        while (cut < S.live.length && nowW - S.live[cut].wall > 300) { cut++; }
        if (S.live.length - cut > 25000) { cut = S.live.length - 25000; }
        if (cut > 0) { S.live.splice(0, cut); }
}

export function tickMic() {
        const analyser = audioState.analyser;
        if (!analyser) return;
        analyser.getByteFrequencyData(audioState.fdBuf);

        if (audioState.workletMode) {
                const fresh = audioState.pitch && (performance.now() - audioState.pitchAt < 1000);
                if (fresh) {
                        applyPitch(audioState.pitch);
                        return;
                }
                const starting = performance.now() - audioState.workletStartedAt < 2500;
                if (!audioState.pitch && starting) return;
                /* No messages for a second: the worklet died, switch to polling. */
                audioState.workletMode = false;
                console.warn('[VOCNOTES] pitch worklet went silent, falling back to AnalyserNode polling');
        }

        if (analyser.getFloatTimeDomainData) {
                analyser.getFloatTimeDomainData(audioState.tdBuf);
        } else {
                const b = new Uint8Array(audioState.tdBuf.length);
                analyser.getByteTimeDomainData(b);
                for (let i = 0; i < b.length; i++) {
                        audioState.tdBuf[i] = (b[i] - 128) / 128;
                }
        }

        for (let i = 0; i < audioState.tdBuf.length; i++) {
                if (!isFinite(audioState.tdBuf[i])) { audioState.tdBuf[i] = 0; }
        }

        const r = pitchNSDF(audioState.tdBuf, audioState.ctx.sampleRate, LIVE_MIN_RMS, 55, 1200, LIVE_CONF);
        applyPitch(r);
}

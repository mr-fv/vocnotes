import test from 'node:test';
import assert from 'node:assert/strict';
import { clamp, fmt, median, median3, num } from '../static/script/util.js';
import { f2m, m2f, midiName, NOTES, rPct } from '../static/script/music.js';
import { pitchNSDF } from '../static/script/dsp/pitch.js';
import { analyzePitchTrack } from '../static/script/dsp/analyze.js';
import { parseLyrics } from '../static/script/lyrics-parser.js';

const TAU = Math.PI * 2;

function sine(freq, seconds, rate = 12000, amp = 0.5) {
        const n = Math.floor(seconds * rate);
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = Math.sin(TAU * freq * i / rate) * amp;
        return out;
}

test('clamp limits a value to the given range', () => {
        assert.equal(clamp(-5, 0, 10), 0);
        assert.equal(clamp(5, 0, 10), 5);
        assert.equal(clamp(15, 0, 10), 10);
});

test('fmt formats minutes and tenths, including the 60-second rollover', () => {
        assert.equal(fmt(0), '0:00.0');
        assert.equal(fmt(9.94), '0:09.9');
        assert.equal(fmt(65.25), '1:05.3');
        assert.equal(fmt(59.96), '1:00.0');
        assert.equal(fmt(NaN), '0:00.0');
        assert.equal(fmt(-1), '0:00.0');
});

test('median and median3 pick the middle value', () => {
        assert.equal(median([3, 1, 2]), 2);
        assert.equal(median3(3, 1, 2), 2);
        assert.equal(median3(1, 1, 2), 1);
});

test('num renders finite values and an em dash for the rest', () => {
        assert.equal(num(440.04, 1), '440.0');
        assert.equal(num(NaN), '—');
});

test('note names cover sharps, octaves and invalid input', () => {
        assert.equal(NOTES.length, 12);
        assert.equal(midiName(60), 'C4');
        assert.equal(midiName(61), 'C♯4');
        assert.equal(midiName(59), 'B3');
        assert.equal(midiName(56), 'G♯3');
        assert.equal(midiName(58), 'A♯3');
        assert.equal(midiName(NaN), '—');
});

test('f2m/m2f round-trip across the vocal range', () => {
        assert.equal(f2m(440), 69);
        assert.equal(m2f(69), 440);
        for (let m = 36; m <= 96; m++) {
                assert.ok(Math.abs(f2m(m2f(m)) - m) < 1e-9, `midi ${m}`);
        }
        assert.ok(Math.abs(f2m(246.94) - 59) < 0.01);
        assert.ok(Math.abs(f2m(233.08) - 58) < 0.01);
});

test('rPct maps the vocal range onto 0..100 and clamps outside it', () => {
        assert.equal(rPct(36), 0);
        assert.equal(rPct(96), 100);
        assert.equal(rPct(20), 0);
        assert.equal(rPct(120), 100);
});

test('pitchNSDF finds a 440 Hz sine and rejects silence', () => {
        const r = pitchNSDF(sine(440, 0.2, 12000), 12000, 0.004, 70, 1000, 0.4);
        assert.ok(r.f > 438 && r.f < 442, `f=${r.f}`);
        assert.ok(r.c > 0.9, `confidence=${r.c}`);

        const silence = pitchNSDF(new Float32Array(1024), 12000, 0.004, 70, 1000, 0.4);
        assert.equal(silence.f, 0);
        assert.equal(silence.rms, 0);
});

test('pitchNSDF finds low and high vocal notes', () => {
        for (const f of [70, 82.41, 110, 220, 523.25, 880]) {
                const r = pitchNSDF(sine(f, 0.25, 12000), 12000, 0.004, 70, 1000, 0.4);
                assert.ok(Math.abs(r.f - f) < 2, `${f} Hz -> ${r.f}`);
        }
        /* Above the requested range the detector must not invent a note. */
        const above = pitchNSDF(sine(1050, 0.25, 12000), 12000, 0.004, 70, 1000, 0.4);
        assert.equal(above.f, 0);
});

test('analyzePitchTrack reports progress and a stable pitch curve', () => {
        const samples = sine(440, 2, 12000);
        const it = analyzePitchTrack(samples, 12000, 1024, 512);
        let progress = 0;
        let step = it.next();
        while (!step.done) {
                assert.ok(step.value.done > 0 && step.value.total >= step.value.done);
                progress++;
                step = it.next();
        }
        assert.ok(progress >= 1);
        const pitch = step.value;
        assert.ok(pitch.length > 40);
        const voiced = Array.from(pitch).filter(f => f > 0);
        assert.ok(voiced.length > pitch.length * 0.9, `voiced ${voiced.length}/${pitch.length}`);
        const avg = voiced.reduce((a, b) => a + b, 0) / voiced.length;
        assert.ok(Math.abs(avg - 440) < 2, `average ${avg}`);
});

test('parseLyrics splits text, sections and timestamps', () => {
        const tokens = parseLyrics('[Verse]Hello {$t:12.5}world{$t:1:05.5}!');
        assert.deepEqual(tokens.map(t => t.type), ['text', 'sect', 'text', 'time', 'text', 'time', 'text']);
        assert.equal(tokens[0].text, '');
        assert.equal(tokens[1].text, 'Verse');
        assert.equal(tokens[2].text, 'Hello ');
        assert.equal(tokens[3].text, '12.5');
        assert.equal(tokens[3].time, 12.5);
        assert.equal(tokens[4].text, 'world');
        assert.equal(tokens[5].text, '1:05.5');
        assert.equal(tokens[5].time, 65.5);
        assert.equal(tokens[6].text, '!');
});

test('parseLyrics keeps empty and malformed input harmless', () => {
        assert.deepEqual(parseLyrics(''), [{ type: 'text', text: '' }]);
        assert.deepEqual(parseLyrics('plain'), [{ type: 'text', text: 'plain' }]);
        const tokens = parseLyrics('{$t:abc}x');
        assert.equal(tokens[1].type, 'time');
        assert.ok(Number.isNaN(tokens[1].time));
});

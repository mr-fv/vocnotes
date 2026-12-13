/*
 * Central mutable state.
 *
 * The app is a real-time instrument: rewriting the pitch history on every
 * animation frame would be wasteful. Instead of scattering `let` bindings over
 * the bundle, all mutable data lives in four documented stores:
 *
 *   S           — musical/transport state read by the renderer;
 *   ui          — transient UI state (drag handles, lyric positions, meters);
 *   audioState  — Web Audio nodes and live microphone buffers;
 *   renderCache — reusable canvases and spectrum peaks.
 */

export const S = {
        playing: false,
        offset: 0,
        anchor: 0,
        musicBuf: null,
        refBuf: null,
        peaksM: null,
        peaksR: null,
        refPitch: null,
        refStep: 0,
        live: [],
        rangeNotes: [],
        lastMidi: 0,
        dispMidi: 0,
        show: {
                music: true,
                ref: true,
                mic: true
        },
        view: {
                win: 16,
                tLo: 48,
                tHi: 77,
                init: false
        },
        lyrics: {
                lyrAutoscroll: true
        },
        dbfs: -99,
        freq: 0,
        cents: 0,
        voiced: false,
        micOn: false,
        t0: 0,
        t1: 16,
        geo: null
};

export const ui = {
        dragSeek: false,
        stripDrag: false,
        chartDrag: false,
        /* [seconds, HTMLSpanElement] pairs used by auto-scroll */
        lyricTimes: [],
        lastLyricTime: 0,
        lastLyricItem: 0,
        peakDb: -99,
        rangeTick: 0,
        resizer: {
                active: null,
                startX: 0,
                startWidth: 0,
                direction: 1
        }
};

export const audioState = {
        ctx: null,
        musicGain: null,
        refGain: null,
        srcM: null,
        srcR: null,
        micStream: null,
        analyser: null,
        tdBuf: null,
        fdBuf: null,
        worklet: null,
        workletMode: false,
        workletModuleLoaded: false,
        workletStartedAt: 0,
        workletSink: null,
        pitch: null,
        pitchAt: 0,
        hist: []
};

export const renderCache = {
        /* key: 'music' | 'ref' -> { canvas, w, h, color, pk } */
        peaks: new Map(),
        specPeaks: new Float32Array(0)
};

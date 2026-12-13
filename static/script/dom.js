/* Cached DOM references. A module (not a set of globals) keeps the refs importable. */

export const $ = s => document.querySelector(s);

export const el = {
        main: $('main'),
        btnLoadMusic: $('#btnLoadMusic'),
        btnLoadRef: $('#btnLoadRef'),
        btnOpenPlaylist: $('#btnOpenPlaylist'),
        boxLoadMusStatus: $('#btnLoadMusic .m-status'),
        boxLoadRefStatus: $('#btnLoadRef .m-status'),
        rngSeek: $('#seek'),
        rngMusVol: $('#volM'),
        rngRefVol: $('#volR'),
        boxMusVolVal: $('#volMv'),
        boxRefVolVal: $('#volRv'),
        boxMenu: $('#menu'),
        btnLyrics: $('#btnLyrics'),
        btnMenuOpen: $('#btnMenuOpen'),
        btnMenuClose: $('#btnMenuClose'),
        inpFileMus: $('#fileMusic'),
        inpFileRef: $('#fileRef'),
        btnRangeReset: $('#btnRangeReset'),
        btnPlay: $('#btnPlay'),
        btnStart: $('#btnStart'),
        btnRec: $('#btnRec'),
        boxTimeDur: $('#timeDur'),
        boxTimeNow: $('#timeNow'),
        specPanel: $('#specPanel'),
        boxRangeBar: $('#rangeBar'),
        boxRangeTicks: $('#rangeTicks'),
        boxRangeName: $('#rangeName'),
        boxRangeZone: $('#rangeZone'),
        boxRzHi: $('#rzHi'),
        boxRzLo: $('#rzLo'),
        boxRangeEmpty: $('#rangeEmpty'),
        boxRangeInfo: $('#rangeInfo'),
        boxNoteName: $('#noteName'),
        boxNoteRef: $('#noteRef'),
        boxHzVal: $('#hzVal'),
        boxCentsVal: $('#centsVal'),
        boxCentsMark: $('#centsMark'),
        boxDBVal: $('#dbVal'),
        boxDBFill: $('#dbFill'),
        boxDBPeak: $('#dbPeak'),
        boxPlaylist: $('#playlist'),
        boxFileStatus: $('#fileStatus'),
        boxLyrics: $('.lyrics'),
        textLyrics: $('#lyricsText'),
        appVersion: $('#appVersion'),
        btnThemeToggle: $('#btnThemeToggle'),
        inpLyrSize: $('#lyrSize'),
        cvChart: $('#chart'),
        cvStrip: $('#strip'),
        cvSpec: $('#spec'),
        lgMusic: $('#lgMusic'),
        lgRef: $('#lgRef'),
        lgMic: $('#lgMic')
};

export const chips = { music: el.lgMusic, ref: el.lgRef, mic: el.lgMic };

export const setStatus = (e, t) => { e.textContent = t; };

/* Paint the filled part of a range input via the --p custom property. */
export function rngFill(el, val = null) {
        const p = val === null ? (el.value - el.min) / (el.max - el.min) * 100 : val;
        if (val !== null) { el.value = val; }
        el.style.setProperty('--p', p + '%');
}

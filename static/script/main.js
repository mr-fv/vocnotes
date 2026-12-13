/* Application entry point (ES module). */
import { CURRENT_VERSION, C_MUS, C_REF } from './config.js';
import { el } from './dom.js';
import { settings } from './store.js';
import { S, audioState, ui, renderCache } from './state.js';
import { applyTheme, toggleLyrics, toggleInd, toggleTrk, toggleLyr, changeVolume, changeLyrSize, setLyrWidth, updUI } from './ui.js';
import { initCanvases, initRangeTicks, renderRangeBar, drawChart, drawStrip, drawSpec } from './render.js';
import { tickMic, duration, pos, pause, loadPlaylistTrack } from './audio.js';
import { loadLyrics } from './lyrics.js';
import { PLAYLIST } from './playlist.js';
import { runSelfTest } from './selftest.js';
import './events.js';
import './hotkeys.js';

/* ═══════════ boot ═══════════ */

applyTheme(settings.get('data-theme'));
toggleLyrics(settings.get('lyricsOpen'));

for (const ind of ['indNote', 'indHz', 'indDb', 'indRange', 'specPanel', 'indCharts']) {
        toggleInd(ind, settings.get(ind));
}
for (const trk of ['music', 'ref', 'mic']) { toggleTrk(trk, settings.get(trk)); }
for (const lyr of ['lyrAutoscroll']) { toggleLyr(lyr, settings.get(lyr)); }

changeVolume(C_MUS, settings.get('volMUS'));
changeVolume(C_REF, settings.get('volREF'));
changeLyrSize(settings.get('lyrSize'));
setLyrWidth(settings.get('lyrWidth'));

el.appVersion.textContent = 'v' + CURRENT_VERSION;

initCanvases();
initRangeTicks();
renderRangeBar();

for (const track of PLAYLIST) {
        const btn = document.createElement('button');
        btn.classList.add('mbtn', 'psong');
        btn.textContent = track;
        el.boxPlaylist.appendChild(btn);
        btn.addEventListener('click', () => {
                el.boxMenu.removeAttribute('mode');
                loadPlaylistTrack(track);
        });
}

runSelfTest();

/* ═══════════ main cycle ═══════════ */

function frame() {
        try {
                tickMic();
                const d = duration();
                if (S.playing && d > 0 && pos() >= d) { S.offset = d; pause(); }
                drawChart(); drawStrip(); drawSpec();
                updUI();
        } catch (err) {
                if (window.console) console.error('[VOCNOTES]', err);
        }
        requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ═══════════ offline ═══════════ */

if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
        window.addEventListener('load', () => {
                navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url)).catch(err => {
                        console.warn('[VOCNOTES] service worker registration failed:', err);
                });
        });
}

/* Debug handle for automated tests and curious users: open with ?debug=1. */
if (new URLSearchParams(location.search).has('debug')) {
        window.__vocnotes = { S, ui, audioState, renderCache, settings, loadLyrics };
}

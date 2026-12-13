/* Event wiring. Imports the actions instead of relying on shared globals. */
import { S, ui } from './state.js';
import { el, setStatus } from './dom.js';
import {
        play, pause, seek, ensureMic, stopMic, loadAudio, duration
} from './audio.js';
import {
        toggleLyrics, toggleInd, toggleTrk, toggleLyr,
        changeLyrSize, changeVolume, setLyrWidth, resetRange, applyTheme
} from './ui.js';
import { clamp } from './util.js';
import { C_MUS, C_REF } from './config.js';

el.btnPlay.addEventListener('click', () => S.playing ? pause() : play());
el.btnStart.addEventListener('click', () => seek(0));
el.rngSeek.addEventListener('input', e => seek(+e.target.value));
el.rngSeek.addEventListener('pointerdown', () => ui.dragSeek = true);
window.addEventListener('pointerup', () => ui.dragSeek = false);

el.rngMusVol.addEventListener('input', e => { changeVolume(C_MUS, e.target.value); });
el.rngRefVol.addEventListener('input', e => { changeVolume(C_REF, e.target.value); });

el.rngMusVol.addEventListener('wheel', e => { changeVolume(C_MUS, e.target.value - Math.trunc(e.deltaY / 100)); });
el.rngRefVol.addEventListener('wheel', e => { changeVolume(C_REF, e.target.value - Math.trunc(e.deltaY / 100)); });

el.btnLyrics.addEventListener('click', () => toggleLyrics(!el.boxLyrics.classList.contains('open')));
el.btnMenuOpen.addEventListener('click', e => { e.stopPropagation(); el.boxMenu.classList.add('open'); el.boxMenu.removeAttribute('mode'); });
el.btnMenuClose.addEventListener('click', e => {
        e.stopPropagation();
        if (el.boxMenu.getAttribute('mode') === null) {
                el.boxMenu.classList.remove('open');
        } else {
                el.boxMenu.removeAttribute('mode');
        }
});
document.addEventListener('click', e => { if (!el.boxMenu.contains(e.target)) el.boxMenu.classList.remove('open'); });

el.btnLoadMusic.addEventListener('click', () => el.inpFileMus.click());
el.btnLoadRef.addEventListener('click', () => el.inpFileRef.click());
el.btnOpenPlaylist.addEventListener('click', () => { el.boxMenu.setAttribute('mode', 'playlist'); });
el.inpFileMus.addEventListener('change', e => {
        if (e.target.files[0]) loadAudio(C_MUS, e.target.files[0]);
        e.target.value = '';
});
el.inpFileRef.addEventListener('change', e => {
        if (e.target.files[0]) loadAudio(C_REF, e.target.files[0]);
        e.target.value = '';
});
document.querySelectorAll('[data-ind]').forEach(cb => cb.addEventListener('change', () => {
        toggleInd(cb.dataset.ind, cb.checked);
}));

document.querySelectorAll('[data-trk]').forEach(cb => cb.addEventListener('change', () => {
        toggleTrk(cb.dataset.trk, cb.checked);
}));

document.querySelectorAll('[data-lyr]').forEach(cb => cb.addEventListener('change', () => {
        toggleLyr(cb.dataset.lyr, cb.checked);
}));

el.inpLyrSize.addEventListener('change', e => { changeLyrSize(e.target.value); });

el.btnRangeReset.addEventListener('click', resetRange);

function chartSeekEv(e) {
        const r = el.cvChart.getBoundingClientRect(), g = S.geo; if (!g) return;
        const frac = clamp((e.clientX - r.left - g.x0) / g.pw, 0, 1);
        seek(S.t0 + frac * (S.t1 - S.t0));
}
el.cvChart.addEventListener('pointerdown', e => {
        ui.chartDrag = true;
        el.cvChart.setPointerCapture(e.pointerId);
        chartSeekEv(e);
});
el.cvChart.addEventListener('pointermove', e => { if (ui.chartDrag) chartSeekEv(e); });
el.cvChart.addEventListener('pointerup', () => ui.chartDrag = false);
el.cvChart.parentElement.addEventListener('wheel', e => {
        e.preventDefault();
        S.view.win = clamp(S.view.win * (e.deltaY > 0 ? 1.25 : 0.8), 3, Math.max(60, duration() + 30));
}, { passive: false });

function stripSeekEv(e) {
        const D = duration(); if (!D) return;
        const r = el.cvStrip.getBoundingClientRect();
        seek(clamp((e.clientX - r.left) / r.width, 0, 1) * D);
}
el.cvStrip.addEventListener('pointerdown', e => {
        ui.stripDrag = true;
        el.cvStrip.setPointerCapture(e.pointerId);
        stripSeekEv(e);
});
el.cvStrip.addEventListener('pointermove', e => { if (ui.stripDrag) stripSeekEv(e); });
el.cvStrip.addEventListener('pointerup', () => ui.stripDrag = false);

el.btnRec.addEventListener('click', async () => {
        if (!S.micOn) {
                try {
                        if (!(await ensureMic())) return;
                } catch (e) {
                        setStatus(el.boxFileStatus, e.message || 'No access to the microphone.');
                        return;
                }
                el.btnRec.querySelector('b').textContent = 'Stop recording';
                el.btnRec.classList.add('on');
        } else {
                stopMic();
                el.btnRec.querySelector('b').textContent = 'Start recording';
                el.btnRec.classList.remove('on');
        }
});

el.textLyrics.addEventListener('keydown', e => {
        e.stopPropagation();
});

el.btnThemeToggle.addEventListener('click', e => {
        applyTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
});

el.main.addEventListener('pointerdown', (e) => {
        const handle = e.target.closest('.resizer');
        if (!handle || !el.boxLyrics.contains(handle)) { return; }
        e.preventDefault();
        ui.resizer.active = handle;
        handle.setPointerCapture(e.pointerId);
        handle.classList.add('is-active');
        document.body.classList.add('is-resizing');
        ui.resizer.startX = e.clientX;
        ui.resizer.startWidth = el.boxLyrics.getBoundingClientRect().width;
        ui.resizer.direction = handle.classList.contains('resizer-right') ? 1 : -1;
});

el.main.addEventListener('pointermove', (e) => {
        if (!ui.resizer.active) { return; }
        const min = 100;
        const max = Math.max(min, Math.floor(el.main.clientWidth * 0.8));
        const nextWidth = Math.min(max, Math.max(min, ui.resizer.startWidth + (e.clientX - ui.resizer.startX) * ui.resizer.direction));
        setLyrWidth(nextWidth);
});

const stopResize = (e) => {
        if (!ui.resizer.active) { return; }
        ui.resizer.active.releasePointerCapture?.(e.pointerId);
        ui.resizer.active.classList.remove('is-active');
        ui.resizer.active = null;
        document.body.classList.remove('is-resizing');
};

el.main.addEventListener('pointerup', stopResize);
el.main.addEventListener('pointercancel', stopResize);

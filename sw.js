/*
 * VocNotes service worker.
 *
 * The app is 100% local, so a cache-first strategy gives full offline use:
 *  - the shell (HTML, CSS, fonts, modules, worklet, worker) is precached;
 *  - playlist audio is cached on first fetch and reused offline;
 *  - navigations try the network first so updates arrive, then fall back.
 */
const CACHE = 'vocnotes-v4.0.0';

const PRECACHE = [
	'./',
	'./index.html',
	'./favicon.ico',
	'./static/style/style.css',
	'./static/style/fontawesome-free-7.3.1-web/css/fontawesome.min.css',
	'./static/style/fontawesome-free-7.3.1-web/css/solid.min.css',
	'./static/style/fontawesome-free-7.3.1-web/webfonts/fa-solid-900.woff2',
	'./static/font/Manrope/style.css',
	'./static/font/Manrope/Manrope-ExtraLight.woff2',
	'./static/font/Manrope/Manrope-Light.woff2',
	'./static/font/Manrope/Manrope-Regular.woff2',
	'./static/font/Manrope/Manrope-Medium.woff2',
	'./static/font/Manrope/Manrope-SemiBold.woff2',
	'./static/font/Manrope/Manrope-Bold.woff2',
	'./static/font/Manrope/Manrope-ExtraBold.woff2',
	'./static/font/PT_Serif/style.css',
	'./static/font/PT_Serif/PTSerif-Regular.woff2',
	'./static/font/PT_Serif/PTSerif-Bold.woff2',
	'./static/font/PT_Serif/PTSerif-Italic.woff2',
	'./static/font/PT_Serif/PTSerif-BoldItalic.woff2',
	'./static/script/main.js',
	'./static/script/config.js',
	'./static/script/util.js',
	'./static/script/music.js',
	'./static/script/state.js',
	'./static/script/settings.js',
	'./static/script/store.js',
	'./static/script/dom.js',
	'./static/script/render.js',
	'./static/script/lyrics.js',
	'./static/script/lyrics-parser.js',
	'./static/script/audio.js',
	'./static/script/ui.js',
	'./static/script/events.js',
	'./static/script/hotkeys.js',
	'./static/script/playlist.js',
	'./static/script/selftest.js',
	'./static/script/dsp/pitch.js',
	'./static/script/dsp/analyze.js',
	'./static/worklet/pitch-processor.js',
	'./static/worker/analyze-ref-worker.js',
	'./static/favicon/android-chrome-192x192.png',
	'./static/favicon/android-chrome-512x512.png',
	'./static/favicon/apple-touch-icon.png',
	'./static/favicon/favicon-32x32.png',
	'./static/favicon/favicon-16x16.png'
];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE)
			.then(cache => cache.addAll(PRECACHE))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys()
			.then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;

	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	if (req.mode === 'navigate') {
		event.respondWith((async () => {
			try {
				const fresh = await fetch(req);
				const cache = await caches.open(CACHE);
				cache.put(req, fresh.clone());
				return fresh;
			} catch (err) {
				return (await caches.match(req)) ||
					(await caches.match('./index.html')) ||
					Response.error();
			}
		})());
		return;
	}

	event.respondWith((async () => {
		const cached = await caches.match(req);
		if (cached) return cached;
		try {
			const fresh = await fetch(req);
			if (fresh.ok) {
				const cache = await caches.open(CACHE);
				cache.put(req, fresh.clone());
			}
			return fresh;
		} catch (err) {
			return Response.error();
		}
	})());
});

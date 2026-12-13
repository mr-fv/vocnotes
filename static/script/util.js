/* Pure helpers: no DOM, no Web Audio, safe to import from Node tests and workers. */

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export const TAU = Math.PI * 2;

export const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] };

/* Median of three without allocating an array (hot path in the analysis worker). */
export function median3(a, b, c) {
	if (a < b) { return b < c ? b : (a < c ? c : a); }
	return a < c ? a : (b < c ? c : b);
}

/**
 * Format seconds as m:ss.d, rolling 59.96 s up to 1:00.0 instead of "0:60.0".
 */
export function fmt(t) {
	if (!isFinite(t) || t < 0) t = 0;
	const total = Math.round(t * 10) / 10;
	const m = Math.floor(total / 60);
	const s = total - m * 60;
	return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

export const num = (v, d = 1) => isFinite(v) ? v.toFixed(d) : '—';

export function drawLine(g, x1, y1, x2, y2) {
	g.beginPath();
	g.moveTo(x1, y1);
	g.lineTo(x2, y2);
	g.stroke();
}

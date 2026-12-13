/* Shared constants. Keeping them in one place avoids magic strings in the modules. */

export const CURRENT_VERSION = 4.0;

export const fontFamily = 'Manrope';

export const C_MUS = 'MUSIC';
export const C_REF = 'REF';
export const C_MIC = 'MIC';

/* Live microphone detector settings (55 Hz – 1200 Hz covers the vocal range). */
export const LIVE_MIN_RMS = 0.001;
export const LIVE_CONF = 0.25;

/* Reference track analysis: 12 kHz mono, 1024-sample window, 512-sample hop. */
export const REF_RATE = 12000;
export const REF_FRAME = 1024;
export const REF_HOP = 512;

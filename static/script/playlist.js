/*
 * Prepared playlist tracks.
 *
 * Each entry is a key that maps to /static/playlist/<key>.json with:
 *   { "music": "file.mp3", "vocal": "file.mp3", "lyrics": "..." | null }
 *
 * The playlist folder is deployment-specific and intentionally empty in the
 * repository; add keys here when the audio files are deployed.
 */
export const PLAYLIST = [];

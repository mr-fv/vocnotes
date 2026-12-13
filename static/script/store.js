import { SettingsManager } from './settings.js';

/* Single settings instance shared by the modules (no global window binding). */
export const settings = new SettingsManager();

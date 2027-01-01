import {
  CUSTOM_THEME_PROPERTIES,
  parseCustomThemeCss
} from '../../shared/customThemeCss.js';
import {
  CUSTOM_THEME_ID,
  isPlainTheme,
  normalizeDarkMode,
  resolveTheme
} from '../constants/themes';

// Dark mode belongs to the device, not the profile: the wall display can be
// dark while the same person's phone stays light.
const DARK_MODE_KEY = 'lx_dark_mode';
const deviceDarkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');

export function readDarkMode() {
  try {
    return normalizeDarkMode(localStorage.getItem(DARK_MODE_KEY));
  } catch {
    return 'off';
  }
}

export function storeDarkMode(mode) {
  try {
    localStorage.setItem(DARK_MODE_KEY, normalizeDarkMode(mode));
  } catch {
    // Without storage the choice simply lasts until the next reload.
  }
}

export function shownThemeFor(themeId, darkMode) {
  return resolveTheme(themeId, darkMode, deviceDarkQuery?.matches);
}

export function onDeviceDarkChange(listener) {
  deviceDarkQuery?.addEventListener?.('change', listener);
  return () => deviceDarkQuery?.removeEventListener?.('change', listener);
}

export function applyCustomThemeCss(css) {
  const result = parseCustomThemeCss(css);
  if (!result.valid) return result;
  for (const property of CUSTOM_THEME_PROPERTIES) {
    document.documentElement.style.removeProperty(property);
  }
  for (const [property, value] of Object.entries(result.variables)) {
    document.documentElement.style.setProperty(property, value);
  }
  return result;
}

export function applyThemePresentation(
  themeId,
  customThemeCss = '',
  darkMode = 'off'
) {
  const nextTheme = shownThemeFor(themeId, darkMode);
  document.documentElement.setAttribute('data-theme', nextTheme);
  document.documentElement.setAttribute(
    'data-theme-style',
    isPlainTheme(nextTheme) ? 'plain' : 'illustrated'
  );
  return applyCustomThemeCss(
    nextTheme === CUSTOM_THEME_ID ? customThemeCss : ''
  );
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ADULT_THEMES,
  CHILD_THEMES,
  CUSTOM_THEME_ID,
  PET_THEMES,
  normalizeDarkMode,
  resolveTheme
} from '../src/constants/themes.js';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const isDarkInCss = id =>
  new RegExp(`\\[data-theme='${id}'\\] \\{\\s*color-scheme: dark;`).test(css);

test('dark mode gives every design a dark one the same profile can use', () => {
  for (const group of [ADULT_THEMES, CHILD_THEMES, PET_THEMES]) {
    for (const { id } of group) {
      const shown = resolveTheme(id, 'on', false);
      assert.ok(isDarkInCss(shown), `${id} -> ${shown} is dark`);
      assert.ok(group.some(theme => theme.id === shown));
      if (isDarkInCss(id)) assert.equal(shown, id);
    }
  }
  assert.equal(resolveTheme(CUSTOM_THEME_ID, 'on', false), 'graphite');
});

test('dark mode follows the device only when automatic', () => {
  assert.equal(resolveTheme('light', 'auto', true), 'midnight');
  assert.equal(resolveTheme('light', 'auto', false), 'light');
  assert.equal(resolveTheme('light', 'off', true), 'light');
  assert.equal(resolveTheme('', 'off', true), 'light');
  assert.equal(normalizeDarkMode('unexpected'), 'off');
  assert.equal(normalizeDarkMode(null), 'off');
});

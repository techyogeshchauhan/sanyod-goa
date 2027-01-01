import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// satsang.css: the dark room of Maharaj Ji's videos.
const styles = ['theme', 'satsang'].map((name) => readFileSync(`src/styles/${name}.css`, 'utf8')).join('\n');
function color(name: string): string {
  const hex = new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(styles)?.[1];
  if (!hex) throw new Error(`The styles have no colour --${name}`);
  return hex;
}

/** Relative luminance and contrast as in WCAG 2. */
const light = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
function contrast(a: string, b: string) {
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y) as [number, number];
  return (bright + 0.05) / (dark + 0.05);
}

it.each([
  // Buttons: white text on a colour
  ...['saffron-fill', 'saffron-600', 'indigo', 'sage', 'rose', 'ink'].map((fill) => ['surface', fill]),
  // Text on the backgrounds it is used on
  ...['bg', 'surface', 'surface-2', 'saffron-50'].map((back) => ['saffron-600', back]),
  ...['bg', 'surface', 'surface-2'].map((back) => ['muted', back]),
  ...['bg', 'surface'].map((back) => ['faint', back]),
  ...['indigo', 'sage', 'rose', 'sky'].map((tone) => [tone, `${tone}-50`]),
  // The video section: on its darkest, its brightest and its warmest background, and the symbols on gold
  ...['ivory', 'lamp-pale', 'haze', 'lamp'].flatMap((text) => ['night', 'dusk', 'ember'].map((back) => [text, back])),
  ['night', 'lamp'],
])('%s on %s can be read easily (4.5:1)', (text, back) => {
  expect(contrast(color(text!), color(back!))).toBeGreaterThanOrEqual(4.5);
});

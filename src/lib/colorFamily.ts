import { rgbToLab } from './palette';

export const COLOR_FAMILIES = [
  'Black',
  'White',
  'Grey',
  'Brown',
  'Red',
  'Orange',
  'Yellow',
  'Green',
  'Blue',
  'Purple',
  'Pink',
] as const;

export type ColorFamily = (typeof COLOR_FAMILIES)[number];

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function getColorFamily(hex: string): ColorFamily {
  const [r, g, b] = parseHexRgb(hex);
  const [L, a, bb] = rgbToLab(r, g, b);
  const chroma = Math.hypot(a, bb);

  // Neutral check first (lightness + low chroma)
  if (chroma < 10) {
    if (L < 22) return 'Black';
    if (L > 86) return 'White';
    return 'Grey';
  }
  if (L < 8 && chroma < 12) return 'Black';
  if (L > 92 && chroma < 15) return 'White';

  let hue = (Math.atan2(bb, a) * 180) / Math.PI;
  if (hue < 0) hue += 360;

  // Warm dark/desaturated hues read as Brown (tan, camel, espresso, rust-brown), while vivid <40° stays Red
  if ((hue >= 40 && hue <= 78 && (L < 68 || chroma < 44)) || (hue >= 15 && hue < 40 && chroma < 38)) {
    return 'Brown';
  }

  if (hue < 40 || hue >= 345) return L > 65 && chroma < 48 ? 'Pink' : 'Red';
  if (hue < 55) return 'Orange';
  if (hue < 95) return 'Yellow';
  if (hue < 185) return 'Green';
  if (hue < 302) return 'Blue';
  if (hue < 332) return 'Purple';
  return 'Pink';
}

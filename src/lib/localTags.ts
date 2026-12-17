import type { TagResult } from '../../server/schemas';
import type { Category, Silhouette } from '../types';

const CATEGORY_KEYWORDS: Array<{ category: Category; words: string[] }> = [
  {
    category: 'Outerwear',
    words: ['jacket', 'coat', 'overcoat', 'blazer', 'trench', 'parka', 'bomber', 'windbreaker'],
  },
  {
    category: 'Bottoms',
    words: ['jeans', 'trousers', 'pants', 'chinos', 'shorts', 'skirt', 'denim', 'cargo'],
  },
  {
    category: 'Footwear',
    words: ['shoe', 'shoes', 'boot', 'boots', 'sneaker', 'sneakers', 'loafer', 'derby', 'sandal'],
  },
  {
    category: 'Accessories',
    words: ['bag', 'scarf', 'tote', 'cap', 'hat', 'belt', 'beanie', 'sunglasses', 'watch'],
  },
  {
    category: 'Tops',
    words: ['shirt', 'tee', 'tshirt', 'knit', 'sweater', 'hoodie', 'polo', 'top', 'blouse', 'cardigan'],
  },
];

function cleanFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const spaced = withoutExt
    .replace(/[_.-]+/g, ' ')
    .replace(/\b(img|pxl|dsc|photo|image)\s*\d+\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!spaced) return 'Uploaded garment';

  const titled = spaced
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

  return titled.slice(0, 60);
}

function guessCategory(lower: string): Category {
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  for (const { category, words } of CATEGORY_KEYWORDS) {
    if (words.some((w) => tokens.includes(w))) {
      return category;
    }
  }
  return 'Tops';
}

function guessSilhouette(lower: string): Silhouette {
  if (lower.includes('crop')) return 'Cropped';
  if (lower.includes('wide') || lower.includes('palazzo')) return 'Wide-Leg';
  if (lower.includes('tailor') || lower.includes('blazer') || lower.includes('taper') || lower.includes('derby')) {
    return 'Tailored';
  }
  if (lower.includes('boxy') || lower.includes('oversized')) return 'Boxy';
  return 'Relaxed';
}

function guessWarmth(lower: string): TagResult['warmth'] {
  if (/\b(coat|overcoat|wool|knit|sweater|parka|jacket|fleece|hoodie)\b/.test(lower)) {
    return 'heavy';
  }
  if (/\b(tee|tshirt|linen|shorts|sandal|tank|poplin)\b/.test(lower)) {
    return 'light';
  }
  return 'mid';
}

function guessFabric(lower: string): string {
  if (lower.includes('wax')) return 'Waxed cotton';
  if (lower.includes('wool')) return 'Wool';
  if (lower.includes('denim') || lower.includes('jeans') || lower.includes('selvedge')) return 'Denim';
  if (lower.includes('linen')) return 'Linen';
  if (lower.includes('leather')) return 'Leather';
  if (lower.includes('suede')) return 'Suede';
  if (lower.includes('cotton') || lower.includes('poplin') || lower.includes('canvas')) return 'Cotton';
  return 'Unknown fabric';
}

export function guessLocalTags(filename: string): TagResult {
  const name = cleanFilename(filename);
  const lower = filename.toLowerCase();

  return {
    name,
    category: guessCategory(lower),
    silhouette: guessSilhouette(lower),
    fabricGuess: guessFabric(lower),
    warmth: guessWarmth(lower),
    occasions: ['Everyday'],
    stylingNote: 'Check tags and add a styling note.',
  };
}

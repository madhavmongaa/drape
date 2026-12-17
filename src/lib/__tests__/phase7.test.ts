import { describe, expect, it } from 'vitest';
import { parseBrief, parseBudget } from '../brief';
import { suggestOutfits } from '../stylist';
import type { Garment } from '../../types';

function makeGarment(overrides: Partial<Garment>): Garment {
  return {
    id: 'g-1',
    name: 'Waxed Cropped Jacket',
    category: 'Outerwear',
    silhouette: 'Boxy',
    fabricGuess: 'Waxed cotton',
    warmth: 'mid',
    occasions: ['Gallery Night'],
    stylingNote: 'Note',
    palette: ['#5A4638'],
    price: 6800,
    gsm: 340,
    imageId: 'i',
    originalImageId: 'i',
    thumbId: 't',
    imageW: 800,
    imageH: 1000,
    cleanup: 'original',
    tagSource: 'starter',
    editedFields: [],
    createdAt: 1,
    ...overrides,
  };
}

const wardrobe: Garment[] = [
  makeGarment({ id: 'outer-1', name: 'Waxed Cropped Jacket', category: 'Outerwear', silhouette: 'Boxy', palette: ['#4F5540'], price: 6800, occasions: ['Gallery Night', 'Street'] }),
  makeGarment({ id: 'outer-2', name: 'Long Wool Overcoat', category: 'Outerwear', silhouette: 'Tailored', palette: ['#111111'], price: 12500, warmth: 'heavy', occasions: ['Gallery Night'] }),
  makeGarment({ id: 'top-1', name: 'Cropped Ribbed Knit', category: 'Tops', silhouette: 'Cropped', palette: ['#8D4834'], price: 2900, occasions: ['Gallery Night'] }),
  makeGarment({ id: 'top-2', name: 'Heavyweight Boxy Tee', category: 'Tops', silhouette: 'Boxy', palette: ['#1D1E21'], price: 1400, warmth: 'light', occasions: ['Street', 'Everyday'] }),
  makeGarment({ id: 'bot-1', name: 'Pleated Wide-Leg Trousers', category: 'Bottoms', silhouette: 'Wide-Leg', palette: ['#5A4638'], price: 3800, occasions: ['Gallery Night'] }),
  makeGarment({ id: 'bot-2', name: 'Tapered Black Trousers', category: 'Bottoms', silhouette: 'Tailored', palette: ['#111111'], price: 3600, occasions: ['Gallery Night'] }),
  makeGarment({ id: 'shoe-1', name: 'Leather Derby Shoes', category: 'Footwear', silhouette: 'Tailored', palette: ['#111111'], price: 4200, occasions: ['Gallery Night'] }),
  makeGarment({ id: 'acc-1', name: 'Natural Canvas Tote', category: 'Accessories', silhouette: 'Relaxed', palette: ['#F0EDE6'], price: 900, occasions: ['Everyday'] }),
];

describe('brief', () => {
  it('parses all budget formats, occasion, weather, and colours', () => {
    expect(parseBudget('₹18k')).toBe(18000);
    expect(parseBudget('18,000')).toBe(18000);
    expect(parseBudget('under 18000')).toBe(18000);
    expect(parseBudget('Rs 18k')).toBe(18000);
    expect(parseBudget('1.2 lakh')).toBe(120000);

    const parsed = parseBrief('Rainy evening gallery opening in Delhi, layered earth tones, under ₹18k');
    expect(parsed.budget).toBe(18000);
    expect(parsed.occasion).toBe('Gallery Night');
    expect(parsed.weather.needsOuterwear).toBe(true);
    expect(parsed.families).toEqual(['Brown', 'Green', 'Orange', 'White']);
  });
});

describe('stylist', () => {
  it('respects Delhi rainy gallery brief under ₹18k and is deterministic', () => {
    const brief = 'Rainy evening gallery opening in Delhi, layered earth tones, under ₹18k';
    const r1 = suggestOutfits(wardrobe, brief);
    const r2 = suggestOutfits(wardrobe, brief);

    expect(r1.outfits.length).toBeGreaterThan(0);
    expect(r1.outfits[0].totalPrice).toBeLessThanOrEqual(18000);
    expect(r1.outfits[0].pieces.some((p) => p.category === 'Outerwear')).toBe(true);
    expect(r1.outfits[0].id).toBe(r2.outfits[0].id);
  });

  it('handles impossible budget, missing shoes, and distinct anchor reasons', () => {
    const over = suggestOutfits(wardrobe, 'under ₹5,000');
    expect(over.outfits).toEqual([]);
    expect(over.message).toContain('Nothing fits ₹5,000');
    expect(over.message).toContain('closest is');

    const noShoes = suggestOutfits(wardrobe.filter((g) => g.category !== 'Footwear'), 'Gallery opening');
    expect(noShoes.outfits).toEqual([]);
    expect(noShoes.message).toContain('no shoes');

    const a1 = suggestOutfits(wardrobe, 'Gallery opening', 'outer-1').outfits[0]?.reason;
    const a2 = suggestOutfits(wardrobe, 'Gallery opening', 'top-2').outfits[0]?.reason;
    const a3 = suggestOutfits(wardrobe, 'Gallery opening', 'bot-2').outfits[0]?.reason;
    expect(new Set([a1, a2, a3]).size).toBe(3);
  });
});

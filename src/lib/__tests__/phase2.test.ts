import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ARCHIVE_FILTERS,
  filterGarments,
  getAvailableColorFamilies,
  hasActiveFilters,
} from '../archiveFilter';
import type { Garment } from '../../types';

function makeGarment(overrides: Partial<Garment>): Garment {
  return {
    id: 'g-1',
    name: 'Waxed Cropped Jacket',
    category: 'Outerwear',
    silhouette: 'Boxy',
    fabricGuess: 'Waxed cotton',
    warmth: 'mid',
    occasions: ['Gallery Night', 'Street'],
    stylingNote: 'Pair with wide trousers.',
    palette: ['#5C3A21', '#111111'],
    price: 6800,
    gsm: 340,
    imageId: 'img-1',
    originalImageId: 'img-1',
    thumbId: 'thumb-1',
    imageW: 800,
    imageH: 1000,
    cleanup: 'original',
    tagSource: 'starter',
    editedFields: [],
    createdAt: 1,
    ...overrides,
  };
}

const sample: Garment[] = [
  makeGarment({
    id: 'g-1',
    name: 'Waxed Cropped Jacket',
    category: 'Outerwear',
    silhouette: 'Boxy',
    fabricGuess: 'Waxed cotton',
    occasions: ['Gallery Night'],
    palette: ['#5C3A21'], // Brown
  }),
  makeGarment({
    id: 'g-2',
    name: 'Wide-Leg Wool Trousers',
    category: 'Bottoms',
    silhouette: 'Wide-Leg',
    fabricGuess: 'Brushed wool',
    occasions: ['Gallery Night', 'Runway'],
    palette: ['#111111'], // Black
  }),
  makeGarment({
    id: 'g-3',
    name: 'Cobalt Poplin Shirt',
    category: 'Tops',
    silhouette: 'Relaxed',
    fabricGuess: 'Crisp cotton poplin',
    occasions: ['Everyday'],
    palette: ['#1B4D89'], // Blue
  }),
];

describe('archiveFilter', () => {
  it('returns only colour families present in the archive', () => {
    const families = getAvailableColorFamilies(sample).map((c) => c.family);
    expect(families).toEqual(['Black', 'Brown', 'Blue']);
  });

  it('combines category, silhouette, colour family, and search across name/fabric/occasion', () => {
    expect(hasActiveFilters(DEFAULT_ARCHIVE_FILTERS)).toBe(false);

    const byOccasion = filterGarments(sample, {
      ...DEFAULT_ARCHIVE_FILTERS,
      query: 'runway',
    });
    expect(byOccasion.map((g) => g.id)).toEqual(['g-2']);

    const byFabricAndCategory = filterGarments(sample, {
      ...DEFAULT_ARCHIVE_FILTERS,
      category: 'Outerwear',
      query: 'waxed',
    });
    expect(byFabricAndCategory.map((g) => g.id)).toEqual(['g-1']);

    const combined = filterGarments(sample, {
      category: 'Bottoms',
      silhouette: 'Wide-Leg',
      colorFamily: 'Black',
      query: 'wool',
    });
    expect(combined.map((g) => g.id)).toEqual(['g-2']);

    const mismatch = filterGarments(sample, {
      ...DEFAULT_ARCHIVE_FILTERS,
      category: 'Tops',
      colorFamily: 'Brown',
    });
    expect(mismatch).toEqual([]);
  });
});

import { getColorFamily, type ColorFamily, COLOR_FAMILIES } from './colorFamily';
import type { Category, Garment, Silhouette } from '../types';

export interface ArchiveFilters {
  category: Category | 'All';
  silhouette: Silhouette | 'All';
  colorFamily: ColorFamily | null;
  query: string;
}

export const DEFAULT_ARCHIVE_FILTERS: ArchiveFilters = {
  category: 'All',
  silhouette: 'All',
  colorFamily: null,
  query: '',
};

export function hasActiveFilters(filters: ArchiveFilters): boolean {
  return (
    filters.category !== 'All' ||
    filters.silhouette !== 'All' ||
    filters.colorFamily !== null ||
    filters.query.trim().length > 0
  );
}

export function getGarmentColorFamilies(garment: Garment): ColorFamily[] {
  const seen = new Set<ColorFamily>();
  for (const hex of garment.palette) {
    seen.add(getColorFamily(hex));
  }
  return Array.from(seen);
}

export interface AvailableColorOption {
  family: ColorFamily;
  swatchHex: string;
}

/**
 * Returns only the colour families that exist in the provided garments,
 * ordered by COLOR_FAMILIES, paired with a representative hex swatch from the archive.
 */
export function getAvailableColorFamilies(garments: Garment[]): AvailableColorOption[] {
  const representative = new Map<ColorFamily, string>();
  for (const g of garments) {
    for (const hex of g.palette) {
      const family = getColorFamily(hex);
      if (!representative.has(family)) {
        representative.set(family, hex);
      }
    }
  }
  return COLOR_FAMILIES.filter((family) => representative.has(family)).map((family) => ({
    family,
    swatchHex: representative.get(family)!,
  }));
}

export function filterGarments(garments: Garment[], filters: ArchiveFilters): Garment[] {
  const q = filters.query.trim().toLowerCase();

  return garments.filter((g) => {
    if (filters.category !== 'All' && g.category !== filters.category) {
      return false;
    }
    if (filters.silhouette !== 'All' && g.silhouette !== filters.silhouette) {
      return false;
    }
    if (filters.colorFamily !== null) {
      const families = getGarmentColorFamilies(g);
      if (!families.includes(filters.colorFamily)) {
        return false;
      }
    }
    if (q.length > 0) {
      const haystack = [g.name, g.fabricGuess, ...g.occasions].join(' ').toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

import { COLOR_FAMILIES, type ColorFamily } from './colorFamily';
import type { Occasion } from '../types';

export interface WeatherConstraint {
  needsOuterwear: boolean;
  warmth: 'light' | 'mid' | 'heavy' | null;
  label: 'rain' | 'cold' | 'hot' | null;
}

export interface ParsedBrief {
  raw: string;
  budget: number | null;
  occasion: Occasion;
  weather: WeatherConstraint;
  families: ColorFamily[];
  monochrome: boolean;
}

export function parseBudget(text: string): number | null {
  const lower = text.toLowerCase();

  // Match lakh formats: "1.2 lakh", "1 lakh", "₹1.5 lakhs"
  const lakhMatch = lower.match(/(?:₹|rs\.?|under|below|max|within)?\s*(\d+(?:\.\d+)?)\s*lakhs?\b/);
  if (lakhMatch) {
    const val = Math.round(parseFloat(lakhMatch[1]) * 100_000);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  // Match "k" formats: "₹18k", "Rs 18k", "under 18k", "18.5k"
  const kMatch = lower.match(/(?:₹|rs\.?|under|below|max|within)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) {
    const val = Math.round(parseFloat(kMatch[1]) * 1000);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  // Match explicit rupee numbers: "₹18,000", "under 18000", "Rs. 12,500", "18,000"
  const numMatch = lower.match(/(?:₹|rs\.?\s*|under\s+|below\s+|max\s+|within\s+)(\d[\d,]{2,})|\b(\d{1,3}(?:,\d{2,3})+)\b/);
  if (numMatch) {
    const rawNum = (numMatch[1] ?? numMatch[2]).replaceAll(',', '');
    const val = parseInt(rawNum, 10);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  return null;
}

export function parseOccasion(text: string): Occasion {
  const lower = text.toLowerCase();
  if (/\b(gallery|opening|dinner|exhibition)\b/.test(lower)) return 'Gallery Night';
  if (/\b(runway|show|fashion week)\b/.test(lower)) return 'Runway';
  if (/\b(street|concert|gig|festival|club)\b/.test(lower)) return 'Street';
  return 'Everyday';
}

export function parseWeather(text: string): WeatherConstraint {
  const lower = text.toLowerCase();
  if (/\b(rain|rainy|monsoon|drizzle)\b/.test(lower)) {
    return { needsOuterwear: true, warmth: 'mid', label: 'rain' };
  }
  if (/\b(cold|winter|chilly|freezing)\b/.test(lower)) {
    return { needsOuterwear: false, warmth: 'heavy', label: 'cold' };
  }
  if (/\b(hot|summer|humid|warm|heat)\b/.test(lower)) {
    return { needsOuterwear: false, warmth: 'light', label: 'hot' };
  }
  return { needsOuterwear: false, warmth: null, label: null };
}

export function parseBrief(text: string): ParsedBrief {
  const lower = text.toLowerCase();
  const families = new Set<ColorFamily>();

  if (/\bearth\s*tones?\b/.test(lower)) {
    families.add('Brown');
    families.add('Green');
    families.add('Orange');
    families.add('White');
  }

  for (const family of COLOR_FAMILIES) {
    const re = new RegExp(`\\b${family.toLowerCase()}\\b`, 'i');
    if (re.test(lower)) {
      families.add(family);
    }
  }

  const monochrome = /\bmonochrome\b/.test(lower);

  return {
    raw: text,
    budget: parseBudget(text),
    occasion: parseOccasion(text),
    weather: parseWeather(text),
    families: Array.from(families),
    monochrome,
  };
}

import { z } from 'zod';

export const CATEGORIES = ['Outerwear', 'Tops', 'Bottoms', 'Footwear', 'Accessories'] as const;
export const SILHOUETTES = ['Boxy', 'Wide-Leg', 'Cropped', 'Tailored', 'Relaxed'] as const;
export const OCCASIONS = ['Gallery Night', 'Street', 'Runway', 'Everyday'] as const;

export const TagResult = z.object({
  name: z.string().min(1).max(60),
  category: z.enum(CATEGORIES),
  silhouette: z.enum(SILHOUETTES),
  fabricGuess: z.string().max(60),
  warmth: z.enum(['light', 'mid', 'heavy']),
  occasions: z.array(z.enum(OCCASIONS)).min(1).max(4),
  stylingNote: z.string().max(140),
});
export type TagResult = z.infer<typeof TagResult>;

export const AnalyzeRequest = z.object({
  imageBase64: z.string().min(100).max(2_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

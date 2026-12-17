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

export const StyleGarmentSummary = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  category: z.enum(CATEGORIES),
  silhouette: z.enum(SILHOUETTES),
  fabric: z.string().max(60),
  colorFamilies: z.array(z.string()).max(4),
  warmth: z.enum(['light', 'mid', 'heavy']),
  occasions: z.array(z.enum(OCCASIONS)),
  price: z.number().nullable(),
});
export type StyleGarmentSummary = z.infer<typeof StyleGarmentSummary>;

export const StyleRequest = z.object({
  brief: z.string().max(400),
  anchorId: z.string().nullable(),
  budget: z.number().nullable(),
  garments: z.array(StyleGarmentSummary).min(1).max(60),
});
export type StyleRequest = z.infer<typeof StyleRequest>;

export const StyleResult = z.object({
  title: z.string().min(1).max(60),
  pieceIds: z.array(z.string().min(1)).min(4).max(5),
  proportion: z.string().min(1).max(240),
  colour: z.string().min(1).max(240),
  context: z.string().min(1).max(240),
});
export type StyleResult = z.infer<typeof StyleResult>;

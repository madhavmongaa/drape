import { StyleResult, TagResult, type StyleGarmentSummary } from '../../server/schemas';
import type { Category, Garment } from '../types';
import { getColorFamily } from './colorFamily';
import { resizeForAnalyze } from './images';
import type { OutfitSuggestion } from './stylist';

export function mergeAiTags(garment: Garment, aiTags: TagResult): Garment {
  const edited = new Set(garment.editedFields);
  return {
    ...garment,
    name: edited.has('name') ? garment.name : aiTags.name,
    category: edited.has('category') ? garment.category : aiTags.category,
    silhouette: edited.has('silhouette') ? garment.silhouette : aiTags.silhouette,
    fabricGuess: edited.has('fabricGuess') ? garment.fabricGuess : aiTags.fabricGuess,
    warmth: edited.has('warmth') ? garment.warmth : aiTags.warmth,
    occasions: edited.has('occasions') ? garment.occasions : aiTags.occasions,
    stylingNote: edited.has('stylingNote') ? garment.stylingNote : aiTags.stylingNote,
    tagSource: 'gemini',
  };
}

export async function analyzeGarmentPhoto(
  blob: Blob,
  signal?: AbortSignal,
): Promise<TagResult | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  try {
    const payload = await resizeForAnalyze(blob);
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: unknown } | null;
    if (!json?.ok) return null;
    const parsed = TagResult.safeParse(json.data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function validateAiOutfit(
  result: StyleResult,
  garments: Garment[],
  anchorId: string | null,
  budget: number | null,
): OutfitSuggestion | null {
  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const uniqueIds = new Set(result.pieceIds);
  if (uniqueIds.size !== result.pieceIds.length) return null;
  if (result.pieceIds.length < 4 || result.pieceIds.length > 5) return null;
  if (anchorId && !uniqueIds.has(anchorId)) return null;

  const pieces: Garment[] = [];
  const seenCategories = new Set<Category>();

  for (const id of result.pieceIds) {
    const g = garmentMap.get(id);
    if (!g) return null;
    if (seenCategories.has(g.category)) return null;
    seenCategories.add(g.category);
    pieces.push(g);
  }

  const totalPrice = pieces.reduce((sum, p) => sum + (p.price ?? 0), 0);
  if (budget !== null && totalPrice > budget) return null;

  return {
    id: `ai-${pieces.map((p) => p.id).join('+')}`,
    title: result.title,
    pieces,
    totalPrice,
    score: 100,
    reason: `${result.proportion} ${result.colour} ${result.context}`,
  };
}

export async function requestAiStyle(
  garments: Garment[],
  brief: string,
  anchorId: string | null,
  budget: number | null,
  signal?: AbortSignal,
): Promise<OutfitSuggestion | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const summaries: StyleGarmentSummary[] = garments.slice(0, 60).map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    silhouette: g.silhouette,
    fabric: g.fabricGuess,
    colorFamilies: Array.from(new Set(g.palette.map(getColorFamily))).slice(0, 4),
    warmth: g.warmth,
    occasions: g.occasions,
    price: g.price,
  }));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch('/api/style', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        brief,
        anchorId,
        budget,
        garments: summaries,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as { ok?: boolean; data?: unknown } | null;
    if (!json?.ok) return null;
    const parsed = StyleResult.safeParse(json.data);
    if (!parsed.success) return null;
    return validateAiOutfit(parsed.data, garments, anchorId, budget);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

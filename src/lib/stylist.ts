import { parseBrief, type ParsedBrief } from './brief';
import { getColorFamily, type ColorFamily } from './colorFamily';
import { formatINR } from './money';
import type { Category, Garment } from '../types';

export interface OutfitSuggestion {
  id: string;
  title: string;
  pieces: Garment[];
  totalPrice: number;
  score: number;
  reason: string;
}

export interface StylistResponse {
  brief: ParsedBrief;
  outfits: OutfitSuggestion[];
  message: string | null;
  cheapestOverBudget: OutfitSuggestion | null;
}

const NEUTRALS = new Set<ColorFamily>(['Black', 'White', 'Grey']);
const WHEEL: ColorFamily[] = ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Brown'];

function wheelDistance(a: ColorFamily, b: ColorFamily): number {
  const ia = WHEEL.indexOf(a);
  const ib = WHEEL.indexOf(b);
  if (ia === -1 || ib === -1) return 4;
  const diff = Math.abs(ia - ib);
  return Math.min(diff, WHEEL.length - diff);
}

function primaryColorFamily(garment: Garment): ColorFamily {
  const hex = garment.palette[0];
  return hex ? getColorFamily(hex) : 'Black';
}

function scorePieceForBrief(garment: Garment, brief: ParsedBrief): number {
  let s = 0;
  if (garment.occasions.includes(brief.occasion)) s += 10;
  if (brief.weather.warmth && garment.warmth === brief.weather.warmth) s += 8;
  const fam = primaryColorFamily(garment);
  if (brief.families.length > 0 && brief.families.includes(fam)) s += 10;
  else if (NEUTRALS.has(fam)) s += 4;
  if (brief.budget !== null && garment.price !== null && garment.price <= brief.budget * 0.6) s += 3;
  return s;
}

function scoreColor(pieces: Garment[], brief: ParsedBrief): number {
  const families = pieces.map(primaryColorFamily);
  const strong = Array.from(new Set(families.filter((f) => !NEUTRALS.has(f))));

  let pts = 40;
  if (brief.monochrome) {
    if (strong.length <= 1) pts = 40;
    else pts = Math.max(5, 40 - (strong.length - 1) * 18);
  } else if (strong.length <= 1) {
    pts = 40;
  } else if (strong.length === 2) {
    const d = wheelDistance(strong[0], strong[1]);
    pts = d <= 2 ? 38 : 26;
  } else {
    pts = Math.max(0, 40 - (strong.length - 2) * 15);
  }

  if (brief.families.length > 0) {
    const matched = families.filter((f) => brief.families.includes(f) || NEUTRALS.has(f)).length;
    const ratio = matched / pieces.length;
    pts = Math.round(pts * (0.45 + 0.55 * ratio));
  }

  return Math.min(40, Math.max(0, pts));
}

function scoreProportion(pieces: Garment[]): number {
  const topOrOuter = pieces.filter((p) => p.category === 'Outerwear' || p.category === 'Tops');
  const bottom = pieces.find((p) => p.category === 'Bottoms');
  if (!bottom || topOrOuter.length === 0) return 15;

  const topSil = topOrOuter[0].silhouette;
  const botSil = bottom.silhouette;

  if ((topSil === 'Cropped' || topSil === 'Boxy') && botSil === 'Wide-Leg') return 30;
  if (topSil === 'Relaxed' && botSil === 'Tailored') return 30;
  if (topSil === 'Tailored' && (botSil === 'Wide-Leg' || botSil === 'Relaxed')) return 26;
  if (topSil === 'Boxy' && botSil === 'Relaxed') return 8;
  if (topSil === botSil) return 15;
  return 22;
}

function scoreOccasion(pieces: Garment[], brief: ParsedBrief): number {
  const hits = pieces.filter((p) => p.occasions.includes(brief.occasion)).length;
  return Math.round((hits / pieces.length) * 20);
}

function scoreWeather(pieces: Garment[], brief: ParsedBrief): number {
  if (!brief.weather.warmth && !brief.weather.needsOuterwear) return 10;
  let pts = 0;
  if (brief.weather.needsOuterwear) {
    const hasOuter = pieces.some((p) => p.category === 'Outerwear');
    pts += hasOuter ? 6 : 0;
    const warmHits = pieces.filter((p) => p.warmth === 'mid' || p.warmth === 'heavy').length;
    pts += Math.round((warmHits / pieces.length) * 4);
    return pts;
  }
  const hits = pieces.filter((p) => p.warmth === brief.weather.warmth).length;
  return Math.round((hits / pieces.length) * 10);
}

function hashIds(pieces: Garment[]): number {
  let h = 0;
  for (const p of pieces) {
    for (let i = 0; i < p.id.length; i++) {
      h = (h * 31 + p.id.charCodeAt(i)) >>> 0;
    }
  }
  return h;
}

function buildReason(pieces: Garment[], brief: ParsedBrief): string {
  const variant = hashIds(pieces) % 3;
  const outer = pieces.find((p) => p.category === 'Outerwear');
  const top = pieces.find((p) => p.category === 'Tops');
  const bottom = pieces.find((p) => p.category === 'Bottoms');
  const shoe = pieces.find((p) => p.category === 'Footwear');
  const lead = outer ?? top ?? pieces[0];

  // Sentence 1: Proportion
  let s1: string;
  if (lead && bottom) {
    const leadShort = lead.name.toLowerCase();
    const botShort = bottom.name.toLowerCase();
    if ((lead.silhouette === 'Cropped' || lead.silhouette === 'Boxy') && bottom.silhouette === 'Wide-Leg') {
      s1 =
        variant === 0
          ? `The ${leadShort} stops at the waistband, so the ${botShort} read longer.`
          : variant === 1
            ? `A ${lead.silhouette.toLowerCase()} ${leadShort} leaves room for the ${botShort} to carry the volume.`
            : `Pairing the ${leadShort} above ${botShort} keeps the waist sharp and the leg wide.`;
    } else if (lead.silhouette === 'Relaxed' && bottom.silhouette === 'Tailored') {
      s1 =
        variant === 0
          ? `The ${leadShort} drapes cleanly over the sharper line of the ${botShort}.`
          : `Soft volume in the ${leadShort} balances the tailored cut of the ${botShort}.`;
    } else {
      s1 = `The ${lead.silhouette.toLowerCase()} ${leadShort} pairs cleanly with the ${bottom.silhouette.toLowerCase()} ${botShort}.`;
    }
  } else {
    s1 = `${lead.name} anchors the silhouette with balanced volume across the layers.`;
  }

  // Sentence 2: Colour
  const families = pieces.map((p) => ({ piece: p, fam: primaryColorFamily(p) }));
  const strong = Array.from(new Set(families.filter((f) => !NEUTRALS.has(f.fam)).map((f) => f.fam)));
  const neutralPiece = families.find((f) => NEUTRALS.has(f.fam));
  let s2: string;
  if (strong.length >= 2) {
    const anchorPart = shoe && NEUTRALS.has(primaryColorFamily(shoe))
      ? `, while the ${primaryColorFamily(shoe).toLowerCase()} ${shoe.name.toLowerCase()} grounds both.`
      : '.';
    s2 =
      variant === 0
        ? `${strong[0]} sits close to ${strong[1].toLowerCase()} in tone${anchorPart}`
        : `${strong[0]} and ${strong[1].toLowerCase()} balance each other${anchorPart}`;
  } else if (strong.length === 1 && neutralPiece) {
    s2 = `${strong[0]} carries the focus while ${neutralPiece.fam.toLowerCase()} keeps the palette restrained.`;
  } else {
    s2 = `Monochrome neutrals let texture and silhouette do the work.`;
  }

  // Sentence 3: Occasion or weather
  const fabricPiece = outer ?? top ?? pieces[0];
  let s3: string;
  if (brief.weather.label === 'rain') {
    s3 = `${fabricPiece.fabricGuess || 'Layered cotton'} handles damp evening weather for ${brief.occasion}.`;
  } else if (brief.weather.label === 'cold') {
    s3 = `${fabricPiece.fabricGuess || 'Heavy layering'} holds warmth for cold ${brief.occasion.toLowerCase()} hours.`;
  } else if (brief.weather.label === 'hot') {
    s3 = `Light ${fabricPiece.fabricGuess.toLowerCase() || 'weaves'} stay breathable through warm weather.`;
  } else {
    s3 =
      variant === 0
        ? `Built for ${brief.occasion} with ${fabricPiece.fabricGuess.toLowerCase() || 'structured textures'}.`
        : `Suited to ${brief.occasion} without feeling overdressed.`;
  }

  return `${s1} ${s2} ${s3}`;
}

function buildTitle(pieces: Garment[], brief: ParsedBrief): string {
  const outer = pieces.find((p) => p.category === 'Outerwear');
  const lead = outer ?? pieces.find((p) => p.category === 'Tops') ?? pieces[0];
  const fam = primaryColorFamily(lead);
  if (brief.weather.label === 'rain') return `Rainy ${brief.occasion}`;
  if (brief.monochrome) return `Monochrome ${brief.occasion}`;
  return `${fam} ${brief.occasion}`.slice(0, 32);
}

function makeSuggestion(pieces: Garment[], brief: ParsedBrief): OutfitSuggestion {
  const totalPrice = pieces.reduce((sum, p) => sum + (p.price ?? 0), 0);
  const score =
    scoreColor(pieces, brief) +
    scoreProportion(pieces) +
    scoreOccasion(pieces, brief) +
    scoreWeather(pieces, brief);
  return {
    id: pieces.map((p) => p.id).join('+'),
    title: buildTitle(pieces, brief),
    pieces,
    totalPrice,
    score,
    reason: buildReason(pieces, brief),
  };
}

function pickTopDiverse(candidates: OutfitSuggestion[], limit = 3): OutfitSuggestion[] {
  const picked: OutfitSuggestion[] = [];
  for (const cand of candidates) {
    const candIds = new Set(cand.pieces.map((p) => p.id));
    const tooSimilar = picked.some((existing) => {
      let diff = 0;
      for (const p of existing.pieces) {
        if (!candIds.has(p.id)) diff++;
      }
      for (const id of candIds) {
        if (!existing.pieces.some((p) => p.id === id)) diff++;
      }
      return diff < 2;
    });
    if (!tooSimilar) {
      picked.push(cand);
      if (picked.length === limit) break;
    }
  }
  return picked;
}

export function suggestOutfits(
  garments: Garment[],
  briefText: string,
  anchorId: string | null = null,
): StylistResponse {
  const brief = parseBrief(briefText);
  const anchor = anchorId ? garments.find((g) => g.id === anchorId) ?? null : null;

  const byCat = (cat: Category): Garment[] => {
    const list = garments.filter((g) => g.category === cat);
    list.sort((a, b) => scorePieceForBrief(b, brief) - scorePieceForBrief(a, brief));
    const top6 = list.slice(0, 6);
    if (anchor && anchor.category === cat) {
      return [anchor];
    }
    return top6;
  };

  const tops = byCat('Tops');
  const bottoms = byCat('Bottoms');
  const footwear = byCat('Footwear');
  const outerwear = byCat('Outerwear');
  const accessories = byCat('Accessories');

  if (tops.length === 0) {
    return { brief, outfits: [], message: 'There are no tops in the archive yet.', cheapestOverBudget: null };
  }
  if (bottoms.length === 0) {
    return { brief, outfits: [], message: 'There are no bottoms in the archive yet.', cheapestOverBudget: null };
  }
  if (footwear.length === 0) {
    return { brief, outfits: [], message: 'There are no shoes in the archive yet.', cheapestOverBudget: null };
  }

  const outerOpts: Array<Garment | null> =
    anchor?.category === 'Outerwear'
      ? [anchor]
      : brief.weather.needsOuterwear && outerwear.length > 0
        ? outerwear
        : [null, ...outerwear];

  const accOpts: Array<Garment | null> =
    anchor?.category === 'Accessories' ? [anchor] : [null, ...accessories];

  const allCombos: OutfitSuggestion[] = [];
  for (const t of tops) {
    for (const b of bottoms) {
      for (const f of footwear) {
        for (const o of outerOpts) {
          for (const a of accOpts) {
            const pieces = [o, t, b, f, a].filter((p): p is Garment => p !== null);
            if (pieces.length < 4 || pieces.length > 5) continue;
            if (anchor && !pieces.some((p) => p.id === anchor.id)) continue;
            allCombos.push(makeSuggestion(pieces, brief));
          }
        }
      }
    }
  }

  if (allCombos.length === 0) {
    return {
      brief,
      outfits: [],
      message: 'Add an outerwear or accessory piece to build a 4-piece outfit.',
      cheapestOverBudget: null,
    };
  }

  const withinBudget =
    brief.budget !== null
      ? allCombos.filter((c) => c.totalPrice <= brief.budget!)
      : allCombos;

  if (withinBudget.length === 0 && brief.budget !== null) {
    const cheapest = [...allCombos].sort((a, b) => a.totalPrice - b.totalPrice)[0];
    return {
      brief,
      outfits: [],
      message: `Nothing fits ${formatINR(brief.budget)}. The closest is ${formatINR(cheapest.totalPrice)}.`,
      cheapestOverBudget: cheapest,
    };
  }

  withinBudget.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.totalPrice !== b.totalPrice) return a.totalPrice - b.totalPrice;
    return a.id.localeCompare(b.id);
  });

  const outfits = pickTopDiverse(withinBudget, 3);
  return {
    brief,
    outfits,
    message: null,
    cheapestOverBudget: null,
  };
}

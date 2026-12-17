import { getLayout, LIMITS, type TemplateId, type TextRole } from './layouts';
import { formatINR } from './money';
import type { BoardNode, Category, Garment, GarmentNode, Look, PaletteNode, TextNode } from '../types';

const CATEGORY_ORDER: Record<Category, number> = {
  Outerwear: 0,
  Tops: 1,
  Bottoms: 2,
  Footwear: 3,
  Accessories: 4,
};

export const TEMPLATE_META: Array<{ id: TemplateId; label: string }> = [
  { id: 'hero', label: 'Hero + accessories' },
  { id: 'stack', label: 'Vertical stack' },
  { id: 'split', label: 'Split grid' },
  { id: 'moodboard', label: 'Moodboard' },
];

export function getTemplateAvailability(
  templateId: TemplateId,
  pieceCount: number,
): { enabled: boolean; reason: string | null } {
  const { min, max } = LIMITS[templateId];
  if (pieceCount >= min && pieceCount <= max) {
    return { enabled: true, reason: null };
  }
  const rangeText = min === max ? `${min} pieces` : `${min}–${max} pieces`;
  return {
    enabled: false,
    reason: `Needs ${rangeText} (has ${pieceCount})`,
  };
}

export function computeLookAutoPrice(look: Look, garments: Garment[]): {
  total: number;
  missingPriceCount: number;
} {
  const map = new Map(garments.map((g) => [g.id, g]));
  let total = 0;
  let missingPriceCount = 0;

  for (const node of look.nodes) {
    if (node.type !== 'garment') continue;
    const g = map.get(node.garmentId);
    if (!g || g.price === null) {
      missingPriceCount += 1;
    } else {
      total += g.price;
    }
  }

  return { total, missingPriceCount };
}

function defaultTextForRole(role: TextRole, look: Look, total: number): string {
  switch (role) {
    case 'title':
      return look.name.toUpperCase();
    case 'season':
      return 'WINTER 2026';
    case 'note':
      return 'Add a styling note.';
    case 'price':
      return formatINR(total);
    case 'credit':
      return 'DRAPE STUDIO';
  }
}

/**
 * Arranges existing pieces and text into a template, creates missing text/palette nodes,
 * and never deletes the user's words.
 */
export function arrangeLookWithTemplate(
  look: Look,
  garments: Garment[],
  templateId: TemplateId,
): Look {
  const garmentNodes = look.nodes.filter((n): n is GarmentNode => n.type === 'garment');
  const { enabled } = getTemplateAvailability(templateId, garmentNodes.length);
  if (!enabled) return look;

  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const sortedGarments = [...garmentNodes].sort((a, b) => {
    if (templateId === 'hero' && look.anchorId) {
      if (a.garmentId === look.anchorId && b.garmentId !== look.anchorId) return -1;
      if (b.garmentId === look.anchorId && a.garmentId !== look.anchorId) return 1;
    }
    const ga = garmentMap.get(a.garmentId);
    const gb = garmentMap.get(b.garmentId);
    const oa = ga ? CATEGORY_ORDER[ga.category] : 99;
    const ob = gb ? CATEGORY_ORDER[gb.category] : 99;
    return oa - ob;
  });

  const layout = getLayout(templateId, look.format, sortedGarments.length);
  const { total } = computeLookAutoPrice(look, garments);

  const arrangedGarments: GarmentNode[] = sortedGarments.map((node, i) => {
    const box = layout.pieces[i];
    return {
      ...node,
      x: Math.round(box.x + box.w / 2),
      y: Math.round(box.y + box.h / 2),
      w: Math.round(box.w),
      h: Math.round(box.h),
      rotation: box.rotation ?? 0,
    };
  });

  const existingPalette = look.nodes.find((n): n is PaletteNode => n.type === 'palette');
  const paletteNode: PaletteNode = {
    id: existingPalette?.id ?? crypto.randomUUID(),
    type: 'palette',
    x: Math.round(layout.palette.x + layout.palette.w / 2),
    y: Math.round(layout.palette.y + layout.palette.h / 2),
    w: Math.round(layout.palette.w),
    h: Math.round(layout.palette.h),
    rotation: 0,
  };

  const roles: TextRole[] = ['title', 'season', 'note', 'price', 'credit'];
  const existingTexts = new Map<TextRole, TextNode>();
  for (const n of look.nodes) {
    if (n.type === 'text' && !existingTexts.has(n.role)) {
      existingTexts.set(n.role, n);
    }
  }

  const textNodes: TextNode[] = roles.map((role) => {
    const slot = layout.text[role];
    const prev = existingTexts.get(role);
    const isAutoPrice = role === 'price' ? (prev ? prev.auto : true) : false;
    return {
      id: prev?.id ?? crypto.randomUUID(),
      type: 'text',
      role,
      text: prev ? prev.text : defaultTextForRole(role, look, total),
      x: Math.round(slot.x + slot.w / 2),
      y: Math.round(slot.y + slot.h / 2),
      w: Math.round(slot.w),
      h: Math.round(slot.h),
      rotation: 0,
      size: slot.size,
      align: slot.align,
      auto: isAutoPrice,
    };
  });

  const nodes: BoardNode[] = [...arrangedGarments, paletteNode, ...textNodes];

  return {
    ...look,
    template: templateId,
    nodes,
    updatedAt: Date.now(),
  };
}

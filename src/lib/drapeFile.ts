import { z } from 'zod';
import { CATEGORIES, OCCASIONS, SILHOUETTES } from '../../server/schemas';
import { getImage, putImage } from '../store/db';
import type { BoardNode, Garment, Look } from '../types';

export const MAX_DRAPE_FILE_BYTES = 150 * 1024 * 1024;
const SAFE_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const GarmentFileSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  category: z.enum(CATEGORIES),
  silhouette: z.enum(SILHOUETTES),
  fabricGuess: z.string().max(60),
  warmth: z.enum(['light', 'mid', 'heavy']),
  occasions: z.array(z.enum(OCCASIONS)).min(1).max(4),
  stylingNote: z.string().max(140),
  palette: z.array(z.string().regex(/^#[0-9a-fA-F]{3,8}$/)).max(4),
  price: z.number().min(0).max(10_000_000).nullable(),
  gsm: z.number().min(0).max(5000).nullable(),
  imageId: z.string().min(1).max(80),
  originalImageId: z.string().min(1).max(80),
  thumbId: z.string().min(1).max(80),
  imageW: z.number().min(1).max(10000),
  imageH: z.number().min(1).max(10000),
  cleanup: z.enum(['original', 'framed', 'cutout']),
  tagSource: z.enum(['starter', 'gemini', 'local']),
  editedFields: z.array(z.string().max(40)).max(20),
  createdAt: z.number().finite(),
});

const NodeFileSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string().min(1).max(64),
    type: z.literal('garment'),
    garmentId: z.string().min(1).max(64),
    x: z.number().finite(),
    y: z.number().finite(),
    w: z.number().min(10).max(4000),
    h: z.number().min(10).max(4000),
    rotation: z.number().finite(),
    fit: z.enum(['cover', 'contain']),
  }),
  z.object({
    id: z.string().min(1).max(64),
    type: z.literal('text'),
    role: z.enum(['title', 'season', 'note', 'price', 'credit']),
    text: z.string().max(400),
    x: z.number().finite(),
    y: z.number().finite(),
    w: z.number().min(10).max(4000),
    h: z.number().min(10).max(4000),
    rotation: z.number().finite(),
    size: z.number().min(8).max(400),
    align: z.enum(['left', 'right']),
    auto: z.boolean(),
  }),
  z.object({
    id: z.string().min(1).max(64),
    type: z.literal('palette'),
    x: z.number().finite(),
    y: z.number().finite(),
    w: z.number().min(10).max(4000),
    h: z.number().min(4).max(1000),
    rotation: z.number().finite(),
  }),
]);

const LookFileSchema = z.object({
  id: z.string().min(1).max(64),
  order: z.number().int().min(0).max(500),
  name: z.string().min(1).max(60),
  format: z.enum(['4:5', '16:9']),
  background: z.enum(['paper', 'dark']),
  template: z.enum(['hero', 'stack', 'split', 'moodboard']).nullable(),
  anchorId: z.string().max(64).nullable(),
  nodes: z.array(NodeFileSchema).max(60),
  updatedAt: z.number().finite(),
});

export const DrapeFileSchema = z.object({
  format: z.literal('drape'),
  version: z.literal(1),
  garments: z.array(GarmentFileSchema).max(500),
  looks: z.array(LookFileSchema).max(100),
  images: z.record(z.string().max(80), z.string().regex(SAFE_DATA_URL_RE)),
});

export type DrapeFilePayload = z.infer<typeof DrapeFileSchema>;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  if (!SAFE_DATA_URL_RE.test(dataUrl)) {
    throw new Error('Invalid image data URL');
  }
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportDrapeFile(
  garments: Garment[],
  looks: Look[],
): Promise<{ blob: Blob; filename: string; sizeBytes: number }> {
  const imageIds = new Set<string>();
  for (const g of garments) {
    imageIds.add(g.imageId);
    imageIds.add(g.originalImageId);
    imageIds.add(g.thumbId);
  }

  const images: Record<string, string> = {};
  for (const id of imageIds) {
    const blob = await getImage(id);
    if (!blob) continue;
    const url = await blobToDataUrl(blob);
    if (SAFE_DATA_URL_RE.test(url)) {
      images[id] = url;
    }
  }

  const payload: DrapeFilePayload = {
    format: 'drape',
    version: 1,
    garments,
    looks,
    images,
  };

  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json' });
  return {
    blob,
    filename: 'wardrobe.drape.json',
    sizeBytes: blob.size,
  };
}

/**
 * Validates an imported .drape.json payload, assigns fresh IDs to all garments, looks,
 * and images so existing work is never overwritten, and stores images in IndexedDB.
 */
export async function importDrapeFile(
  file: File,
  existingLookCount: number,
): Promise<{ garments: Garment[]; looks: Look[] } | { error: string }> {
  if (file.size > MAX_DRAPE_FILE_BYTES) {
    return { error: 'This .drape.json file is over 150 MB.' };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return { error: 'This file is not valid JSON. Choose a .drape.json file.' };
  }

  const parsed = DrapeFileSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: 'This .drape.json file is invalid or damaged. Nothing was changed.' };
  }

  const garmentIdMap = new Map<string, string>();
  const imageIdMap = new Map<string, string>();

  for (const [oldImgId, dataUrl] of Object.entries(parsed.data.images)) {
    const newImgId = `imp-${crypto.randomUUID()}`;
    imageIdMap.set(oldImgId, newImgId);
    const blob = await dataUrlToBlob(dataUrl);
    await putImage(newImgId, blob);
  }

  const now = Date.now();
  const garments: Garment[] = parsed.data.garments.map((g, idx) => {
    const newId = crypto.randomUUID();
    garmentIdMap.set(g.id, newId);
    return {
      ...g,
      id: newId,
      imageId: imageIdMap.get(g.imageId) ?? g.imageId,
      originalImageId: imageIdMap.get(g.originalImageId) ?? g.originalImageId,
      thumbId: imageIdMap.get(g.thumbId) ?? g.thumbId,
      createdAt: now + idx,
    };
  });

  const looks: Look[] = parsed.data.looks.map((l, idx) => ({
    ...l,
    id: crypto.randomUUID(),
    order: existingLookCount + idx,
    anchorId: l.anchorId ? (garmentIdMap.get(l.anchorId) ?? null) : null,
    nodes: l.nodes.map((n) => {
      const base = { ...n, id: crypto.randomUUID() };
      if (base.type === 'garment') {
        return {
          ...base,
          garmentId: garmentIdMap.get(base.garmentId) ?? base.garmentId,
        };
      }
      return base;
    }) as BoardNode[],
    updatedAt: now,
  }));

  return { garments, looks };
}

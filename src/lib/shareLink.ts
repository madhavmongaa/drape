import { z } from 'zod';
import { CATEGORIES, OCCASIONS, SILHOUETTES } from '../../server/schemas';
import type { BoardNode, Garment, Look } from '../types';

const pipe = async (bytes: BlobPart, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function encodeShare(value: unknown): Promise<string> {
  const packed = await pipe(JSON.stringify(value), new CompressionStream('deflate-raw'));
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export async function decodeShare(text: string): Promise<unknown> {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'))));
}

export const SHARE_MAX_CHARS = 8000;

const ShareGarmentSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  category: z.enum(CATEGORIES),
  silhouette: z.enum(SILHOUETTES),
  palette: z.array(z.string().regex(/^#[0-9a-fA-F]{3,8}$/)).max(4),
  price: z.number().min(0).max(10_000_000).nullable(),
});

const ShareNodeSchema = z.discriminatedUnion('type', [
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

const ShareLookSchema = z.object({
  id: z.string().min(1).max(64),
  order: z.number().int().min(0).max(200),
  name: z.string().min(1).max(60),
  format: z.enum(['4:5', '16:9']),
  background: z.enum(['paper', 'dark']),
  template: z.enum(['hero', 'stack', 'split', 'moodboard']).nullable(),
  anchorId: z.string().max(64).nullable(),
  nodes: z.array(ShareNodeSchema).max(60),
});

export const SharePayloadSchema = z.object({
  v: z.literal(1),
  looks: z.array(ShareLookSchema).min(1).max(30),
  uploaded: z.array(ShareGarmentSchema).max(120),
});

export type SharePayload = z.infer<typeof SharePayloadSchema>;

export function buildSharePayload(
  looks: Look[],
  garments: Garment[],
): { payload: SharePayload; uploadedPhotoCount: number } {
  const nonEmptyLooks = looks.filter((l) => l.nodes.some((n) => n.type === 'garment'));
  const usedIds = new Set<string>();
  for (const look of nonEmptyLooks) {
    for (const n of look.nodes) {
      if (n.type === 'garment') usedIds.add(n.garmentId);
    }
  }

  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const uploaded: SharePayload['uploaded'] = [];

  for (const id of usedIds) {
    if (id.startsWith('starter-')) continue;
    const g = garmentMap.get(id);
    if (!g) continue;
    uploaded.push({
      id: g.id,
      name: g.name.slice(0, 60),
      category: g.category,
      silhouette: g.silhouette,
      palette: g.palette.slice(0, 4),
      price: g.price,
    });
  }

  const payload: SharePayload = {
    v: 1,
    looks: nonEmptyLooks.map((l, idx) => ({
      id: l.id,
      order: idx,
      name: l.name.slice(0, 60),
      format: l.format,
      background: l.background,
      template: l.template,
      anchorId: l.anchorId,
      nodes: l.nodes.slice(0, 60),
    })),
    uploaded,
  };

  return { payload, uploadedPhotoCount: uploaded.length };
}

export async function createShareUrl(
  looks: Look[],
  garments: Garment[],
  origin: string,
  pathname: string,
): Promise<{ url: string; length: number; tooLong: boolean; uploadedPhotoCount: number }> {
  const { payload, uploadedPhotoCount } = buildSharePayload(looks, garments);
  const encoded = await encodeShare(payload);
  const url = `${origin}${pathname}?view=lookbook#s=${encoded}`;
  return {
    url,
    length: encoded.length,
    tooLong: encoded.length > SHARE_MAX_CHARS,
    uploadedPhotoCount,
  };
}

export async function parseShareHash(
  hash: string,
  starterGarments: Garment[],
): Promise<{ looks: Look[]; garments: Garment[] } | { error: string }> {
  const match = hash.match(/#s=([A-Za-z0-9_-]+)/);
  if (!match) return { error: 'Missing share data.' };

  try {
    const raw = await decodeShare(match[1]);
    const parsed = SharePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return { error: 'This share link is damaged or uses an unsupported format.' };
    }

    const now = Date.now();
    const placeholderGarments: Garment[] = parsed.data.uploaded.map((u, idx) => ({
      id: u.id,
      name: u.name,
      category: u.category,
      silhouette: u.silhouette,
      fabricGuess: '',
      warmth: 'mid',
      occasions: [OCCASIONS[3]],
      stylingNote: '',
      palette: u.palette,
      price: u.price,
      gsm: null,
      imageId: `shared-placeholder-${u.id}`,
      originalImageId: `shared-placeholder-${u.id}`,
      thumbId: `shared-placeholder-${u.id}`,
      imageW: 800,
      imageH: 1000,
      cleanup: 'original',
      tagSource: 'local',
      editedFields: [],
      createdAt: now + idx,
    }));

    const looks: Look[] = parsed.data.looks.map((l) => ({
      ...l,
      nodes: l.nodes as BoardNode[],
      updatedAt: now,
    }));

    return {
      looks,
      garments: [...starterGarments, ...placeholderGarments],
    };
  } catch {
    return { error: 'Could not read this share link. Ask the sender for a new link or .drape.json file.' };
  }
}

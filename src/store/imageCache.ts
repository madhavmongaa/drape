import { getImage } from './db';

interface CachedEntry {
  url: string;
  image: HTMLImageElement;
}

const cache = new Map<string, CachedEntry>();
const pending = new Map<string, Promise<HTMLImageElement | null>>();

export async function loadImageElement(imageId: string): Promise<HTMLImageElement | null> {
  const hit = cache.get(imageId);
  if (hit) return hit.image;

  const inflight = pending.get(imageId);
  if (inflight) return inflight;

  const promise = (async () => {
    const blob = await getImage(imageId);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Failed to decode image ${imageId}`));
        el.src = url;
      });
      cache.set(imageId, { url, image: img });
      return img;
    } catch (err) {
      URL.revokeObjectURL(url);
      console.warn('[drape/imageCache] decode error:', err);
      return null;
    } finally {
      pending.delete(imageId);
    }
  })();

  pending.set(imageId, promise);
  return promise;
}

export async function getImageUrl(imageId: string): Promise<string | null> {
  const hit = cache.get(imageId);
  if (hit) return hit.url;
  await loadImageElement(imageId);
  return cache.get(imageId)?.url ?? null;
}

export function releaseImage(imageId: string): void {
  const entry = cache.get(imageId);
  if (entry) {
    URL.revokeObjectURL(entry.url);
    cache.delete(imageId);
  }
}

export function releaseAllImages(): void {
  for (const entry of cache.values()) {
    URL.revokeObjectURL(entry.url);
  }
  cache.clear();
}

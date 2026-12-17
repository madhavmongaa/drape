import { describe, expect, it } from 'vitest';
import { computeCutoutMask } from '../cleanupMask';
import { guessLocalTags } from '../localTags';
import { MAX_UPLOAD_BYTES, validateUploadFiles } from '../upload';

describe('localTags', () => {
  it('guesses category and cleans filename', () => {
    const jacket = guessLocalTags('waxed_cropped_jacket.jpg');
    expect(jacket.category).toBe('Outerwear');
    expect(jacket.silhouette).toBe('Cropped');
    expect(jacket.name).toBe('Waxed Cropped Jacket');

    const trousers = guessLocalTags('wide-leg-trousers.png');
    expect(trousers.category).toBe('Bottoms');
    expect(trousers.silhouette).toBe('Wide-Leg');

    const boots = guessLocalTags('suede-chelsea-boots.webp');
    expect(boots.category).toBe('Footwear');

    const tote = guessLocalTags('natural_canvas_tote.jpg');
    expect(tote.category).toBe('Accessories');

    const fallback = guessLocalTags('IMG_4021.jpg');
    expect(fallback.category).toBe('Tops');
    expect(fallback.name).toBe('Uploaded garment');
  });
});

describe('upload validation', () => {
  it('rejects non-images, oversized files, and caps at 20 files', () => {
    const pdf = new File(['%PDF'], 'lookbook.pdf', { type: 'application/pdf' });
    const huge = new File([new Uint8Array(10)], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(huge, 'size', { value: MAX_UPLOAD_BYTES + 1 });
    const ok = new File([new Uint8Array(10)], 'shirt.jpg', { type: 'image/jpeg' });

    const res = validateUploadFiles([pdf, huge, ok]);
    expect(res.accepted).toHaveLength(1);
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0]).toContain('is not an image');
    expect(res.errors[1]).toContain('25 MB');

    const many = Array.from({ length: 25 }, (_, i) =>
      new File([new Uint8Array(4)], `p-${i}.jpg`, { type: 'image/jpeg' }),
    );
    const capped = validateUploadFiles(many);
    expect(capped.accepted).toHaveLength(20);
    expect(capped.errors[0]).toContain('first 20');
  });
});

describe('computeCutoutMask', () => {
  it('warns and keeps original when >95% removed (white shirt on white wall)', () => {
    const w = 20;
    const h = 20;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      data[p] = 250;
      data[p + 1] = 250;
      data[p + 2] = 250;
      data[p + 3] = 255;
    }
    const res = computeCutoutMask(data, w, h, 28);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('plainer background');
  });

  it('removes connected background and softens 1px edge', () => {
    const w = 20;
    const h = 20;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const isGarment = x >= 5 && x < 15 && y >= 5 && y < 15;
        data[p] = isGarment ? 20 : 245;
        data[p + 1] = isGarment ? 20 : 243;
        data[p + 2] = isGarment ? 20 : 238;
        data[p + 3] = 255;
      }
    }
    const res = computeCutoutMask(data, w, h, 28);
    expect(res.ok).toBe(true);
    expect(res.mask[0]).toBe(0); // border background
    expect(res.mask[5 * w + 5]).toBe(128); // 1px softened edge
    expect(res.mask[10 * w + 10]).toBe(255); // solid interior
  });
});

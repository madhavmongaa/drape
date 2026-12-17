import { findForegroundBounds, sampleBorderColor } from './cleanupMask';
import type { CutoutWorkerRequest, CutoutWorkerResponse } from './cleanup.worker';

export type CleanupMode = 'original' | 'framed' | 'cutout';

export interface CleanupResult {
  ok: boolean;
  mode: CleanupMode;
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  warning: string | null;
}

let workerInstance: Worker | null = null;
let nextRequestId = 1;

function getCutoutWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./cleanup.worker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

function runWorkerCutout(
  imageData: ImageData,
  tolerance: number,
): Promise<{ ok: boolean; mask: Uint8ClampedArray; reason: string | null }> {
  const worker = getCutoutWorker();
  if (!worker) {
    return import('./cleanupMask').then(({ computeCutoutMask }) => {
      const res = computeCutoutMask(imageData.data, imageData.width, imageData.height, tolerance);
      return { ok: res.ok, mask: res.mask, reason: res.reason };
    });
  }

  const id = nextRequestId++;
  const copy = new Uint8ClampedArray(imageData.data);

  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<CutoutWorkerResponse>) => {
      if (event.data.id !== id) return;
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      resolve({
        ok: event.data.ok,
        mask: new Uint8ClampedArray(event.data.maskBuffer),
        reason: event.data.reason,
      });
    };
    const onError = (err: ErrorEvent) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      reject(new Error(err.message || 'Cutout worker failed'));
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);

    const payload: CutoutWorkerRequest = {
      id,
      buffer: copy.buffer,
      width: imageData.width,
      height: imageData.height,
      tolerance,
    };
    worker.postMessage(payload, [payload.buffer]);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))),
      mime,
      quality,
    );
  });
}

function scaledDimensions(srcW: number, srcH: number, maxLongSide: number): { w: number; h: number } {
  const longSide = Math.max(srcW, srcH);
  if (longSide <= maxLongSide) return { w: srcW, h: srcH };
  const ratio = maxLongSide / longSide;
  return {
    w: Math.max(1, Math.round(srcW * ratio)),
    h: Math.max(1, Math.round(srcH * ratio)),
  };
}

async function makeThumbFromCanvas(source: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  const { w, h } = scaledDimensions(source.width, source.height, 480);
  const thumb = document.createElement('canvas');
  thumb.width = w;
  thumb.height = h;
  const ctx = thumb.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(source, 0, 0, w, h);
  return canvasToBlob(thumb, mime, quality);
}

export async function applyCleanup(
  originalBlob: Blob,
  mode: CleanupMode,
  tolerance = 28,
): Promise<CleanupResult> {
  const bitmap = await createImageBitmap(originalBlob, { imageOrientation: 'from-image' });

  try {
    const fullSize = scaledDimensions(bitmap.width, bitmap.height, 2000);

    if (mode === 'original') {
      const canvas = document.createElement('canvas');
      canvas.width = fullSize.w;
      canvas.height = fullSize.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.drawImage(bitmap, 0, 0, fullSize.w, fullSize.h);
      const mime = originalBlob.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const quality = mime === 'image/jpeg' ? 0.9 : undefined;
      const fullBlob = await canvasToBlob(canvas, mime, quality);
      const thumbBlob = await makeThumbFromCanvas(canvas, mime, quality);
      return {
        ok: true,
        mode: 'original',
        fullBlob,
        thumbBlob,
        width: fullSize.w,
        height: fullSize.h,
        warning: null,
      };
    }

    if (mode === 'framed') {
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = fullSize.w;
      srcCanvas.height = fullSize.h;
      const srcCtx = srcCanvas.getContext('2d');
      if (!srcCtx) throw new Error('Canvas 2D context unavailable');
      srcCtx.drawImage(bitmap, 0, 0, fullSize.w, fullSize.h);

      const srcData = srcCtx.getImageData(0, 0, fullSize.w, fullSize.h);
      const bg = sampleBorderColor(srcData.data, fullSize.w, fullSize.h);
      const bounds = findForegroundBounds(srcData.data, fullSize.w, fullSize.h, bg);

      const frameW = 1080;
      const frameH = 1350;
      const padX = frameW * 0.08;
      const padY = frameH * 0.08;
      const innerW = frameW - padX * 2;
      const innerH = frameH - padY * 2;

      const scale = Math.min(innerW / bounds.w, innerH / bounds.h);
      const drawW = Math.round(bounds.w * scale);
      const drawH = Math.round(bounds.h * scale);
      const drawX = Math.round((frameW - drawW) / 2);
      const drawY = Math.round((frameH - drawH) / 2);

      const out = document.createElement('canvas');
      out.width = frameW;
      out.height = frameH;
      const outCtx = out.getContext('2d');
      if (!outCtx) throw new Error('Canvas 2D context unavailable');
      outCtx.fillStyle = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`;
      outCtx.fillRect(0, 0, frameW, frameH);
      outCtx.drawImage(srcCanvas, bounds.x, bounds.y, bounds.w, bounds.h, drawX, drawY, drawW, drawH);

      const fullBlob = await canvasToBlob(out, 'image/jpeg', 0.9);
      const thumbBlob = await makeThumbFromCanvas(out, 'image/jpeg', 0.9);
      return {
        ok: true,
        mode: 'framed',
        fullBlob,
        thumbBlob,
        width: frameW,
        height: frameH,
        warning: null,
      };
    }

    // Cutout mode: run mask in Web Worker at up to 1200 px long side, then scale mask up to saved photo
    const workerSize = scaledDimensions(bitmap.width, bitmap.height, 1200);
    const workCanvas = document.createElement('canvas');
    workCanvas.width = workerSize.w;
    workCanvas.height = workerSize.h;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) throw new Error('Canvas 2D context unavailable');
    workCtx.drawImage(bitmap, 0, 0, workerSize.w, workerSize.h);
    const workData = workCtx.getImageData(0, 0, workerSize.w, workerSize.h);

    const maskResult = await runWorkerCutout(workData, tolerance);
    if (!maskResult.ok) {
      const fallback = await applyCleanup(originalBlob, 'original', tolerance);
      return {
        ...fallback,
        ok: false,
        warning: maskResult.reason ?? 'Needs a plainer background. Kept the original photo.',
      };
    }

    // Build alpha mask canvas at workerSize, then scale up to fullSize
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = workerSize.w;
    maskCanvas.height = workerSize.h;
    const maskCtx = maskCanvas.getContext('2d');
    if (!maskCtx) throw new Error('Canvas 2D context unavailable');
    const maskImg = maskCtx.createImageData(workerSize.w, workerSize.h);
    for (let i = 0; i < maskResult.mask.length; i++) {
      const p = i * 4;
      maskImg.data[p] = 255;
      maskImg.data[p + 1] = 255;
      maskImg.data[p + 2] = 255;
      maskImg.data[p + 3] = maskResult.mask[i];
    }
    maskCtx.putImageData(maskImg, 0, 0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = fullSize.w;
    outCanvas.height = fullSize.h;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('Canvas 2D context unavailable');
    outCtx.drawImage(bitmap, 0, 0, fullSize.w, fullSize.h);
    outCtx.globalCompositeOperation = 'destination-in';
    outCtx.drawImage(maskCanvas, 0, 0, fullSize.w, fullSize.h);
    outCtx.globalCompositeOperation = 'source-over';

    const fullBlob = await canvasToBlob(outCanvas, 'image/png');
    const thumbBlob = await makeThumbFromCanvas(outCanvas, 'image/png');
    return {
      ok: true,
      mode: 'cutout',
      fullBlob,
      thumbBlob,
      width: fullSize.w,
      height: fullSize.h,
      warning: null,
    };
  } finally {
    bitmap.close();
  }
}

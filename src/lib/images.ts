import { extractPalette } from './palette';

export interface ProcessedImage {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  palette: string[];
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

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))),
      mime,
      quality,
    );
  });
}

function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const { data } = ctx.getImageData(0, 0, w, h);
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 250) return true;
  }
  return false;
}

export async function bitmapToImageData(bitmap: ImageBitmap, maxSide = 96): Promise<ImageData> {
  const { w, h } = scaledDimensions(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(bitmap, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export async function extractPaletteFromBlob(blob: Blob): Promise<{ palette: string[]; width: number; height: number }> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const imgData = await bitmapToImageData(bitmap, 96);
    return {
      palette: extractPalette(imgData, 4),
      width: bitmap.width,
      height: bitmap.height,
    };
  } finally {
    bitmap.close();
  }
}

export async function resizeForAnalyze(
  blob: Blob,
): Promise<{ imageBase64: string; mimeType: 'image/jpeg' }> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const { w, h } = scaledDimensions(bitmap.width, bitmap.height, 1024);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(bitmap, 0, 0, w, h);
    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
    const buf = await jpegBlob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return {
      imageBase64: btoa(binary),
      mimeType: 'image/jpeg',
    };
  } finally {
    bitmap.close();
  }
}

export async function processGarmentImage(blob: Blob): Promise<ProcessedImage> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const fullSize = scaledDimensions(bitmap.width, bitmap.height, 2000);
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = fullSize.w;
    fullCanvas.height = fullSize.h;
    const fullCtx = fullCanvas.getContext('2d');
    if (!fullCtx) throw new Error('Canvas 2D context unavailable');
    fullCtx.drawImage(bitmap, 0, 0, fullSize.w, fullSize.h);

    const isPng = blob.type === 'image/png' && hasTransparency(fullCtx, fullSize.w, fullSize.h);
    const mime = isPng ? 'image/png' : 'image/jpeg';
    const quality = isPng ? undefined : 0.9;
    const fullBlob = await canvasToBlob(fullCanvas, mime, quality);

    const thumbSize = scaledDimensions(bitmap.width, bitmap.height, 480);
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbSize.w;
    thumbCanvas.height = thumbSize.h;
    const thumbCtx = thumbCanvas.getContext('2d');
    if (!thumbCtx) throw new Error('Canvas 2D context unavailable');
    thumbCtx.drawImage(bitmap, 0, 0, thumbSize.w, thumbSize.h);
    const thumbBlob = await canvasToBlob(thumbCanvas, mime, quality);

    const paletteData = await bitmapToImageData(bitmap, 96);
    const palette = extractPalette(paletteData, 4);

    return {
      fullBlob,
      thumbBlob,
      width: fullSize.w,
      height: fullSize.h,
      palette,
    };
  } finally {
    bitmap.close();
  }
}

import Konva from 'konva';
import { loadImageElement } from '../store/imageCache';
import type { Garment, Look } from '../types';
import { computeLookAutoPrice } from './arrange';
import { SIZE } from './layouts';
import {
  getBoardBackgroundFill,
  getGarmentNodeProps,
  getLookPaletteSwatches,
  getPaletteNodeProps,
  getTextNodeProps,
} from './nodeProps';

export async function ensureFonts(): Promise<void> {
  const sample = 'LOOK 01 ₹18,000 –';
  await Promise.all([
    document.fonts.load('400 64px "Instrument Serif"', sample),
    document.fonts.load('400 24px "Inter Variable"', sample),
    document.fonts.load('400 24px "JetBrains Mono Variable"', sample),
  ]);
}

export async function renderPng(
  width: number,
  height: number,
  draw: (layer: Konva.Layer) => void,
  pixelRatio = 1,
): Promise<Blob> {
  await ensureFonts();
  const container = document.createElement('div');
  const stage = new Konva.Stage({ container, width, height });
  try {
    const layer = new Konva.Layer();
    stage.add(layer);
    draw(layer);
    layer.draw();
    const canvas = stage.toCanvas({ pixelRatio });
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
    );
  } finally {
    stage.destroy();
  }
}

export function formatExportFilename(lookName: string): string {
  const slug = lookName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `drape-${slug || 'look'}.png`;
}

export function drawLookToLayer(
  layer: Konva.Layer,
  look: Look,
  garments: Garment[],
  images: Map<string, HTMLImageElement>,
): void {
  const board = SIZE[look.format];
  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const swatches = getLookPaletteSwatches(look, garments, 5);
  const { total: autoPriceTotal } = computeLookAutoPrice(look, garments);

  layer.add(
    new Konva.Rect({
      x: 0,
      y: 0,
      width: board.w,
      height: board.h,
      fill: getBoardBackgroundFill(look.background),
    }),
  );

  for (const node of look.nodes) {
    if (node.type === 'garment') {
      const g = garmentMap.get(node.garmentId);
      const img = g ? images.get(g.imageId) : undefined;
      if (!g) continue;

      if (!img && g.imageId.startsWith('shared-placeholder-')) {
        const fill = g.palette[0] || '#EAE6DD';
        const group = new Konva.Group({
          x: node.x,
          y: node.y,
          width: node.w,
          height: node.h,
          offsetX: node.w / 2,
          offsetY: node.h / 2,
          rotation: node.rotation,
        });
        group.add(
          new Konva.Rect({
            x: 0,
            y: 0,
            width: node.w,
            height: node.h,
            fill,
          }),
        );
        group.add(
          new Konva.Text({
            x: 16,
            y: Math.max(16, node.h / 2 - 14),
            width: Math.max(40, node.w - 32),
            text: g.name,
            fontSize: 22,
            fontFamily: '"Inter Variable", system-ui, sans-serif',
            align: 'center',
            fill: '#F5F3EE',
          }),
        );
        layer.add(group);
        continue;
      }

      if (!img) continue;

      const props = getGarmentNodeProps(
        node,
        img.naturalWidth || g.imageW,
        img.naturalHeight || g.imageH,
      );

      if (node.fit === 'contain' && props.containRect) {
        const group = new Konva.Group({
          x: props.x,
          y: props.y,
          width: props.width,
          height: props.height,
          offsetX: props.offsetX,
          offsetY: props.offsetY,
          rotation: props.rotation,
        });
        group.add(
          new Konva.Image({
            image: img,
            x: props.containRect.x,
            y: props.containRect.y,
            width: props.containRect.width,
            height: props.containRect.height,
          }),
        );
        layer.add(group);
      } else {
        layer.add(
          new Konva.Image({
            image: img,
            x: props.x,
            y: props.y,
            width: props.width,
            height: props.height,
            offsetX: props.offsetX,
            offsetY: props.offsetY,
            rotation: props.rotation,
            crop: props.crop,
          }),
        );
      }
    } else if (node.type === 'text') {
      const props = getTextNodeProps(node, look.background, autoPriceTotal);
      layer.add(
        new Konva.Text({
          x: props.x,
          y: props.y,
          width: props.width,
          height: props.height,
          offsetX: props.offsetX,
          offsetY: props.offsetY,
          rotation: props.rotation,
          text: props.text,
          fontSize: props.fontSize,
          fontFamily: props.fontFamily,
          align: props.align,
          fill: props.fill,
          lineHeight: props.lineHeight,
        }),
      );
    } else {
      const pProps = getPaletteNodeProps(node);
      const count = Math.max(1, swatches.length);
      const swatchW = pProps.width / count;
      const group = new Konva.Group({
        x: pProps.x,
        y: pProps.y,
        width: pProps.width,
        height: pProps.height,
        offsetX: pProps.offsetX,
        offsetY: pProps.offsetY,
        rotation: pProps.rotation,
      });
      swatches.forEach((hex, idx) => {
        group.add(
          new Konva.Rect({
            x: idx * swatchW,
            y: 0,
            width: swatchW,
            height: pProps.height,
            fill: hex,
          }),
        );
      });
      layer.add(group);
    }
  }
}

export async function loadLookImages(
  look: Look,
  garments: Garment[],
): Promise<{ images: Map<string, HTMLImageElement>; missingNames: string[] }> {
  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const images = new Map<string, HTMLImageElement>();
  const missingNames: string[] = [];
  const seenMissing = new Set<string>();

  for (const node of look.nodes) {
    if (node.type !== 'garment') continue;
    const g = garmentMap.get(node.garmentId);
    if (!g) {
      if (!seenMissing.has(node.garmentId)) {
        seenMissing.add(node.garmentId);
        missingNames.push('Deleted garment');
      }
      continue;
    }
    if (g.imageId.startsWith('shared-placeholder-')) continue;
    if (images.has(g.imageId)) continue;
    const el = await loadImageElement(g.imageId);
    if (el) {
      images.set(g.imageId, el);
    } else if (!seenMissing.has(g.id)) {
      seenMissing.add(g.id);
      missingNames.push(g.name);
    }
  }

  return { images, missingNames };
}

export interface ExportedLookFile {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  missingNames: string[];
}

export async function exportLookToPng(
  look: Look,
  garments: Garment[],
  scale: 1 | 2 = 1,
): Promise<ExportedLookFile> {
  const board = SIZE[look.format];
  const { images, missingNames } = await loadLookImages(look, garments);
  const blob = await renderPng(
    board.w,
    board.h,
    (layer) => drawLookToLayer(layer, look, garments, images),
    scale,
  );
  return {
    blob,
    filename: formatExportFilename(look.name),
    width: board.w * scale,
    height: board.h * scale,
    missingNames,
  };
}

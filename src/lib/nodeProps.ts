import { getColorFamily, parseHexRgb } from './colorFamily';
import { formatINR } from './money';
import { deltaE, rgbToLab } from './palette';
import { fitTextToBox } from './textFit';
import type { Garment, GarmentNode, Look, PaletteNode, TextNode } from '../types';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getCoverCrop(imageW: number, imageH: number, boxW: number, boxH: number): CropRect {
  if (imageW <= 0 || imageH <= 0 || boxW <= 0 || boxH <= 0) {
    return { x: 0, y: 0, width: Math.max(1, imageW), height: Math.max(1, imageH) };
  }
  const imgRatio = imageW / imageH;
  const boxRatio = boxW / boxH;

  if (imgRatio > boxRatio) {
    const cropW = imageH * boxRatio;
    return {
      x: (imageW - cropW) / 2,
      y: 0,
      width: cropW,
      height: imageH,
    };
  }

  const cropH = imageW / boxRatio;
  return {
    x: 0,
    y: (imageH - cropH) / 2,
    width: imageW,
    height: cropH,
  };
}

export function getContainRect(imageW: number, imageH: number, boxW: number, boxH: number): CropRect {
  if (imageW <= 0 || imageH <= 0 || boxW <= 0 || boxH <= 0) {
    return { x: 0, y: 0, width: Math.max(1, boxW), height: Math.max(1, boxH) };
  }
  const scale = Math.min(boxW / imageW, boxH / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  return {
    x: (boxW - width) / 2,
    y: (boxH - height) / 2,
    width,
    height,
  };
}

export function getGarmentNodeProps(node: GarmentNode, imageW: number, imageH: number) {
  return {
    id: node.id,
    x: node.x,
    y: node.y,
    width: node.w,
    height: node.h,
    offsetX: node.w / 2,
    offsetY: node.h / 2,
    rotation: node.rotation,
    crop: node.fit === 'cover' ? getCoverCrop(imageW, imageH, node.w, node.h) : undefined,
    containRect: node.fit === 'contain' ? getContainRect(imageW, imageH, node.w, node.h) : undefined,
  };
}

export function getTextFontFamily(role: TextNode['role']): string {
  return role === 'title' || role === 'note'
    ? '"Instrument Serif", Georgia, serif'
    : '"JetBrains Mono Variable", ui-monospace, monospace';
}

export function getBoardTextFill(background: Look['background']): string {
  return background === 'dark' ? '#F3F0EA' : '#111111';
}

export function getBoardBackgroundFill(background: Look['background']): string {
  return background === 'dark' ? '#101113' : '#F5F3EE';
}

export function getTextNodeProps(
  node: TextNode,
  background: Look['background'],
  autoPriceTotal?: number,
) {
  const fontFamily = getTextFontFamily(node.role);
  const lineHeight = node.role === 'title' ? 1.0 : 1.3;
  const rawText =
    node.role === 'price' && node.auto && autoPriceTotal !== undefined
      ? formatINR(autoPriceTotal)
      : node.text;
  const fitted = fitTextToBox(rawText, node.size, node.w, node.h, fontFamily, lineHeight);

  return {
    id: node.id,
    x: node.x,
    y: node.y,
    width: node.w,
    height: node.h,
    offsetX: node.w / 2,
    offsetY: node.h / 2,
    rotation: node.rotation,
    text: fitted.text,
    fullText: rawText,
    truncated: fitted.truncated,
    fontSize: fitted.fontSize,
    fontFamily,
    align: node.align,
    fill: getBoardTextFill(background),
    lineHeight,
  };
}

export function getPaletteNodeProps(node: PaletteNode) {
  return {
    id: node.id,
    x: node.x,
    y: node.y,
    width: node.w,
    height: node.h,
    offsetX: node.w / 2,
    offsetY: node.h / 2,
    rotation: node.rotation,
  };
}

export function getLookPaletteSwatches(look: Look, garments: Garment[], max = 5): string[] {
  const garmentMap = new Map(garments.map((g) => [g.id, g]));
  const weighted: Array<{ hex: string; weight: number }> = [];

  for (const node of look.nodes) {
    if (node.type !== 'garment') continue;
    const g = garmentMap.get(node.garmentId);
    if (!g || g.palette.length === 0) continue;
    const area = Math.max(1, node.w * node.h);
    g.palette.forEach((hex, idx) => {
      const share = idx === 0 ? 0.55 : 0.45 / Math.max(1, g.palette.length - 1);
      weighted.push({ hex, weight: area * share });
    });
  }

  weighted.sort((a, b) => b.weight - a.weight);

  const picked: Array<{ hex: string; lab: [number, number, number] }> = [];
  for (const item of weighted) {
    const [r, g, b] = parseHexRgb(item.hex);
    const lab = rgbToLab(r, g, b);
    if (picked.some((p) => deltaE(p.lab, lab) < 10)) continue;
    picked.push({ hex: item.hex, lab });
    if (picked.length === max) break;
  }

  // Ensure deterministic order if empty
  if (picked.length === 0) {
    for (const g of garments) {
      for (const hex of g.palette) {
        if (getColorFamily(hex)) {
          picked.push({ hex, lab: [0, 0, 0] });
          break;
        }
      }
      if (picked.length === max) break;
    }
  }

  return picked.map((p) => p.hex);
}

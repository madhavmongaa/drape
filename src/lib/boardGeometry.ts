import { getLayout, LIMITS, SIZE, type Format } from './layouts';
import type { BoardNode, Look } from '../types';

export const BOARD_MARGIN = 60;
export const MIN_VISIBLE_PX = 40;
export const SNAP_SCREEN_PX = 8;

export interface SnapGuide {
  orientation: 'v' | 'h';
  pos: number;
}

export interface SnapBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function clampNodeToBoard(
  x: number,
  y: number,
  w: number,
  h: number,
  boardW: number,
  boardH: number,
): { x: number; y: number } {
  const minX = MIN_VISIBLE_PX - w / 2;
  const maxX = boardW - MIN_VISIBLE_PX + w / 2;
  const minY = MIN_VISIBLE_PX - h / 2;
  const maxY = boardH - MIN_VISIBLE_PX + h / 2;
  return {
    x: Math.min(maxX, Math.max(minX, x)),
    y: Math.min(maxY, Math.max(minY, y)),
  };
}

export function computeSnap(
  moving: SnapBox,
  others: SnapBox[],
  boardW: number,
  boardH: number,
  scale: number,
): { x: number; y: number; guides: SnapGuide[] } {
  const threshold = SNAP_SCREEN_PX / Math.max(0.1, scale);

  const vTargets: number[] = [0, BOARD_MARGIN, boardW / 2, boardW - BOARD_MARGIN, boardW];
  const hTargets: number[] = [0, BOARD_MARGIN, boardH / 2, boardH - BOARD_MARGIN, boardH];

  for (const o of others) {
    if (o.id === moving.id) continue;
    vTargets.push(o.x - o.w / 2, o.x, o.x + o.w / 2);
    hTargets.push(o.y - o.h / 2, o.y, o.y + o.h / 2);
  }

  let bestDx = Infinity;
  let snappedX = moving.x;
  let vGuide: number | null = null;

  const xOffsets = [-moving.w / 2, 0, moving.w / 2];
  for (const offset of xOffsets) {
    const edge = moving.x + offset;
    for (const target of vTargets) {
      const dist = Math.abs(target - edge);
      if (dist <= threshold && dist < Math.abs(bestDx)) {
        bestDx = target - edge;
        snappedX = moving.x + bestDx;
        vGuide = target;
      }
    }
  }

  let bestDy = Infinity;
  let snappedY = moving.y;
  let hGuide: number | null = null;

  const yOffsets = [-moving.h / 2, 0, moving.h / 2];
  for (const offset of yOffsets) {
    const edge = moving.y + offset;
    for (const target of hTargets) {
      const dist = Math.abs(target - edge);
      if (dist <= threshold && dist < Math.abs(bestDy)) {
        bestDy = target - edge;
        snappedY = moving.y + bestDy;
        hGuide = target;
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (vGuide !== null) guides.push({ orientation: 'v', pos: vGuide });
  if (hGuide !== null) guides.push({ orientation: 'h', pos: hGuide });

  const clamped = clampNodeToBoard(snappedX, snappedY, moving.w, moving.h, boardW, boardH);
  return { x: clamped.x, y: clamped.y, guides };
}

export function switchLookFormat(look: Look, nextFormat: Format): Look {
  if (look.format === nextFormat) return look;

  const garmentNodes = look.nodes.filter((n) => n.type === 'garment');
  if (
    look.template &&
    garmentNodes.length >= LIMITS[look.template].min &&
    garmentNodes.length <= LIMITS[look.template].max
  ) {
    const layout = getLayout(look.template, nextFormat, garmentNodes.length);
    let gIdx = 0;
    const nextNodes: BoardNode[] = look.nodes.map((node) => {
      if (node.type === 'garment') {
        const box = layout.pieces[gIdx++];
        return {
          ...node,
          x: Math.round(box.x + box.w / 2),
          y: Math.round(box.y + box.h / 2),
          w: Math.round(box.w),
          h: Math.round(box.h),
          rotation: box.rotation ?? 0,
        };
      }
      if (node.type === 'palette') {
        return {
          ...node,
          x: Math.round(layout.palette.x + layout.palette.w / 2),
          y: Math.round(layout.palette.y + layout.palette.h / 2),
          w: Math.round(layout.palette.w),
          h: Math.round(layout.palette.h),
        };
      }
      const slot = layout.text[node.role];
      return {
        ...node,
        x: Math.round(slot.x + slot.w / 2),
        y: Math.round(slot.y + slot.h / 2),
        w: Math.round(slot.w),
        h: Math.round(slot.h),
        size: slot.size,
        align: slot.align,
      };
    });

    return {
      ...look,
      format: nextFormat,
      nodes: nextNodes,
      updatedAt: Date.now(),
    };
  }

  const oldSize = SIZE[look.format];
  const newSize = SIZE[nextFormat];
  const rx = newSize.w / oldSize.w;
  const ry = newSize.h / oldSize.h;
  const uniformScale = Math.min(rx, ry);

  const nextNodes: BoardNode[] = look.nodes.map((node) => ({
    ...node,
    x: Math.round(node.x * rx),
    y: Math.round(node.y * ry),
    w: Math.max(24, Math.round(node.w * uniformScale)),
    h: Math.max(24, Math.round(node.h * uniformScale)),
  }));

  return {
    ...look,
    format: nextFormat,
    nodes: nextNodes,
    updatedAt: Date.now(),
  };
}

import { describe, expect, it } from 'vitest';
import { clampNodeToBoard, computeSnap, switchLookFormat } from '../boardGeometry';
import { getContainRect, getCoverCrop, getGarmentNodeProps } from '../nodeProps';
import type { GarmentNode, Look } from '../../types';

describe('nodeProps', () => {
  it('computes centre-offset Konva props and cover/contain geometry', () => {
    const node: GarmentNode = {
      id: 'n-1',
      type: 'garment',
      garmentId: 'starter-01',
      x: 540,
      y: 675,
      w: 300,
      h: 400,
      rotation: 15,
      fit: 'cover',
    };
    const props = getGarmentNodeProps(node, 1000, 1000);
    expect(props.offsetX).toBe(150);
    expect(props.offsetY).toBe(200);
    expect(props.crop).toEqual({ x: 125, y: 0, width: 750, height: 1000 });

    const coverTall = getCoverCrop(600, 1200, 400, 400);
    expect(coverTall).toEqual({ x: 0, y: 300, width: 600, height: 600 });

    const contain = getContainRect(1000, 500, 400, 400);
    expect(contain).toEqual({ x: 0, y: 100, width: 400, height: 200 });
  });
});

describe('boardGeometry', () => {
  it('clamps pieces so at least 40 px stays inside the board', () => {
    const clamped = clampNodeToBoard(-500, 2000, 200, 300, 1080, 1350);
    expect(clamped.x).toBe(40 - 100); // -60 => right edge at +40
    expect(clamped.y).toBe(1350 - 40 + 150); // top edge at 1310
  });

  it('snaps to board centre within 8 screen pixels', () => {
    const snap = computeSnap(
      { id: 'a', x: 545, y: 670, w: 200, h: 300 },
      [],
      1080,
      1350,
      0.5, // threshold = 16 board px
    );
    expect(snap.x).toBe(540);
    expect(snap.y).toBe(675);
    expect(snap.guides).toEqual([
      { orientation: 'v', pos: 540 },
      { orientation: 'h', pos: 675 },
    ]);
  });

  it('switches format proportionally when no template is active', () => {
    const look: Look = {
      id: 'l-1',
      order: 0,
      name: 'Look 01',
      format: '4:5',
      background: 'paper',
      template: null,
      anchorId: null,
      nodes: [
        {
          id: 'g-1',
          type: 'garment',
          garmentId: 'starter-01',
          x: 540,
          y: 675,
          w: 400,
          h: 500,
          rotation: 0,
          fit: 'cover',
        },
      ],
      updatedAt: 1,
    };

    const wide = switchLookFormat(look, '16:9');
    expect(wide.format).toBe('16:9');
    expect(wide.nodes[0].x).toBe(960);
    expect(wide.nodes[0].y).toBe(540);
    expect(wide.nodes[0].w).toBe(320);
    expect(wide.nodes[0].h).toBe(400);
  });
});

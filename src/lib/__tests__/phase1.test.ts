import { describe, expect, it } from 'vitest';
import { getColorFamily } from '../colorFamily';
import { getLayout } from '../layouts';
import { formatINR } from '../money';
import { extractPalette } from '../palette';
import { useStudio } from '../../store/useStudio';
import type { Look } from '../../types';

function makeImageData(w: number, h: number, fillFn: (x: number, y: number) => [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fillFn(x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h, colorSpace: 'srgb' } as ImageData;
}

describe('Phase 1: money, palette, colorFamily, layouts, and undo', () => {
  it('formats INR with Indian numbering and zero decimals', () => {
    expect(formatINR(17700)).toBe('₹17,700');
    expect(formatINR(125000)).toBe('₹1,25,000');
    expect(formatINR(0)).toBe('₹0');
  });

  it('classifies colour families accurately including dark navy and cream', () => {
    expect(getColorFamily('#141E30')).toBe('Blue'); // dark navy
    expect(getColorFamily('#F5F1E6')).toBe('White'); // cream
    expect(getColorFamily('#111111')).toBe('Black');
    expect(getColorFamily('#808080')).toBe('Grey');
    expect(getColorFamily('#4F5540')).toBe('Green'); // olive
    expect(getColorFamily('#5A4638')).toBe('Brown');
    expect(getColorFamily('#B3261E')).toBe('Red');
  });

  it('extracts deterministic palette ignoring uniform background', () => {
    // White 40x40 image with a solid olive rectangle in the center
    const img = makeImageData(40, 40, (x, y) => {
      if (x >= 10 && x < 30 && y >= 10 && y < 30) return [79, 85, 64]; // #4f5540
      return [245, 243, 238]; // plain pale bg
    });
    const p1 = extractPalette(img, 4);
    const p2 = extractPalette(img, 4);
    expect(p1).toEqual(p2);
    expect(p1[0]).toBe('#4f5540');
  });

  it('builds split layout for 4 pieces and throws out of range', () => {
    const l = getLayout('split', '4:5', 4);
    expect(l.pieces).toHaveLength(4);
    expect(() => getLayout('hero', '4:5', 1)).toThrow(RangeError);
  });

  it('supports up to 50 undo and redo steps for looks only', () => {
    const makeLook = (n: number): Look => ({
      id: 'look-test',
      order: 0,
      name: `Look ${n}`,
      format: '4:5',
      background: 'paper',
      template: null,
      anchorId: null,
      nodes: [],
      updatedAt: n,
    });

    useStudio.setState({
      looks: [makeLook(0)],
      activeLookId: 'look-test',
      past: [],
      future: [],
      initialized: true,
    });

    for (let i = 1; i <= 55; i++) {
      useStudio.getState().commitLooks([makeLook(i)], true);
    }

    expect(useStudio.getState().looks[0].name).toBe('Look 55');
    expect(useStudio.getState().past).toHaveLength(50);

    useStudio.getState().undo();
    expect(useStudio.getState().looks[0].name).toBe('Look 54');

    useStudio.getState().redo();
    expect(useStudio.getState().looks[0].name).toBe('Look 55');

    // Undo all 50 steps -> stops at Look 5 (since 55 - 50 = 5)
    for (let i = 0; i < 60; i++) {
      useStudio.getState().undo();
    }
    expect(useStudio.getState().looks[0].name).toBe('Look 5');
  });
});

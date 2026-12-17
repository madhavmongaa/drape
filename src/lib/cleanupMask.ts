export interface CutoutMaskResult {
  ok: boolean;
  mask: Uint8ClampedArray;
  removedRatio: number;
  reason: string | null;
}

export interface ForegroundBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rgbDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

export function sampleBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) {
        const idx = (y * width + x) * 4;
        if (data[idx + 3] > 200) {
          rs.push(data[idx]);
          gs.push(data[idx + 1]);
          bs.push(data[idx + 2]);
        }
      }
    }
  }

  if (rs.length === 0) return [245, 243, 238];

  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = rs.length >> 1;
  return [rs[mid], gs[mid], bs[mid]];
}

export function computeCutoutMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
): CutoutMaskResult {
  const total = width * height;
  const mask = new Uint8ClampedArray(total);
  mask.fill(255);

  if (total === 0) {
    return { ok: false, mask, removedRatio: 0, reason: 'Needs a plainer background. Kept the original photo.' };
  }

  const [bgR, bgG, bgB] = sampleBorderColor(data, width, height);
  const threshold = Math.max(8, tolerance * 2.2);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  let removed = 0;

  const trySeed = (idx: number) => {
    if (visited[idx]) return;
    const p = idx * 4;
    const alpha = data[p + 3];
    if (alpha < 20 || rgbDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= threshold) {
      visited[idx] = 1;
      mask[idx] = 0;
      queue[tail++] = idx;
      removed++;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + (width - 1));
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur - cx) / width;

    const neighbors: number[] = [];
    if (cx > 0) neighbors.push(cur - 1);
    if (cx < width - 1) neighbors.push(cur + 1);
    if (cy > 0) neighbors.push(cur - width);
    if (cy < height - 1) neighbors.push(cur + width);

    for (const n of neighbors) {
      if (visited[n]) continue;
      visited[n] = 1;
      const p = n * 4;
      const alpha = data[p + 3];
      if (alpha < 20 || rgbDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) <= threshold) {
        mask[n] = 0;
        queue[tail++] = n;
        removed++;
      }
    }
  }

  const removedRatio = removed / total;
  if (removedRatio > 0.95 || removedRatio < 0.05) {
    mask.fill(255);
    return {
      ok: false,
      mask,
      removedRatio,
      reason: 'Needs a plainer background. Kept the original photo.',
    };
  }

  // Soften the edge by 1 px
  const softened = new Uint8ClampedArray(mask);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (mask[idx] !== 255) continue;
      const touchesBg =
        (x > 0 && mask[idx - 1] === 0) ||
        (x < width - 1 && mask[idx + 1] === 0) ||
        (y > 0 && mask[idx - width] === 0) ||
        (y < height - 1 && mask[idx + width] === 0);
      if (touchesBg) {
        softened[idx] = 128;
      }
    }
  }

  return {
    ok: true,
    mask: softened,
    removedRatio,
    reason: null,
  };
}

export function findForegroundBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bgRgb: [number, number, number],
  threshold = 42,
): ForegroundBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  const [bgR, bgG, bgB] = bgRgb;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (data[p + 3] < 20) continue;
      if (rgbDist(data[p], data[p + 1], data[p + 2], bgR, bgG, bgB) > threshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { x: 0, y: 0, w: width, h: height };
  }

  return {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  };
}

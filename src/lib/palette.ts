type Lab = [number, number, number];

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export function rgbToLab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const deltaE = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');

/** Top garment colours, largest first. Pass ImageData from an image scaled to about 96px. */
export function extractPalette({ data, width, height }: ImageData, max = 4): string[] {
  type Px = { lab: Lab; rgb: Lab };
  const at = (i: number): Px => ({
    lab: rgbToLab(data[i], data[i + 1], data[i + 2]),
    rgb: [data[i], data[i + 1], data[i + 2]],
  });

  // Background = median colour of the border, used only if the border is mostly one colour.
  const border: Px[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) {
        const i = (y * width + x) * 4;
        if (data[i + 3] > 200) border.push(at(i));
      }
  const mid = (k: 0 | 1 | 2) => border.map((p) => p.lab[k]).sort((a, b) => a - b)[border.length >> 1] ?? 0;
  const bg: Lab = [mid(0), mid(1), mid(2)];
  const plain = border.length > 0 && border.filter((p) => deltaE(p.lab, bg) < 12).length / border.length > 0.7;

  const all: Px[] = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) all.push(at(i));
  const garment = plain ? all.filter((p) => deltaE(p.lab, bg) >= 12) : all;
  const px = garment.length > all.length * 0.05 ? garment : all;
  if (px.length === 0) return [];

  // k-means with farthest-point seeds, so the same photo always gives the same palette.
  const mean = (list: Px[], key: 'lab' | 'rgb'): Lab =>
    [0, 1, 2].map((k) => list.reduce((s, p) => s + p[key][k], 0) / list.length) as Lab;
  let centres: Lab[] = [mean(px, 'lab')];
  while (centres.length < 6) {
    let best = px[0],
      bestD = -1;
    for (const p of px) {
      const d = Math.min(...centres.map((c) => deltaE(p.lab, c)));
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    centres.push(best.lab);
  }
  let groups: Px[][] = [];
  for (let step = 0; step < 10; step++) {
    groups = centres.map(() => []);
    for (const p of px) {
      let n = 0;
      for (let c = 1; c < centres.length; c++) if (deltaE(p.lab, centres[c]) < deltaE(p.lab, centres[n])) n = c;
      groups[n].push(p);
    }
    centres = centres.map((c, i) => (groups[i].length ? mean(groups[i], 'lab') : c));
  }

  const picked: Lab[] = [];
  const result: string[] = [];
  for (const g of groups.filter((g) => g.length > px.length * 0.03).sort((a, b) => b.length - a.length)) {
    const lab = mean(g, 'lab');
    if (picked.some((p) => deltaE(p, lab) < 10)) continue;
    picked.push(lab);
    result.push(`#${mean(g, 'rgb').map(hex).join('')}`);
    if (result.length === max) break;
  }
  return result;
}

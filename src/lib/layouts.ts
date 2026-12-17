export type Format = '4:5' | '16:9';
export type TemplateId = 'hero' | 'stack' | 'split' | 'moodboard';
export type Box = { x: number; y: number; w: number; h: number; rotation?: number };
export type TextRole = 'title' | 'season' | 'note' | 'price' | 'credit';
export type TextSlot = Box & { size: number; align: 'left' | 'right' };
export type Layout = { pieces: Box[]; text: Record<TextRole, TextSlot>; palette: Box };

export const SIZE: Record<Format, { w: number; h: number }> = {
  '4:5': { w: 1080, h: 1350 },
  '16:9': { w: 1920, h: 1080 },
};

export const LIMITS: Record<TemplateId, { min: number; max: number }> = {
  hero: { min: 2, max: 3 },
  stack: { min: 2, max: 3 },
  split: { min: 2, max: 4 },
  moodboard: { min: 3, max: 6 },
};

const box = (x: number, y: number, w: number, h: number, rotation = 0): Box => ({ x, y, w, h, rotation });
const text = (x: number, y: number, w: number, h: number, size: number, align: 'left' | 'right' = 'left'): TextSlot => ({
  x,
  y,
  w,
  h,
  size,
  align,
});

/** Split a length into n equal parts with a gap. Returns [start, size] pairs. */
const divide = (start: number, length: number, n: number, gap: number): [number, number][] => {
  const size = (length - gap * (n - 1)) / n;
  return Array.from({ length: n }, (_, i) => [start + i * (size + gap), size]);
};

type Builder = (n: number) => Layout;

const BUILDERS: Record<TemplateId, Record<Format, Builder>> = {
  hero: {
    '4:5': (n) => ({
      pieces: [box(60, 190, 620, 900), ...divide(190, 900, n - 1, 30).map(([y, h]) => box(710, y, 310, h))],
      text: {
        title: text(60, 52, 620, 110, 104),
        season: text(710, 64, 310, 30, 22, 'right'),
        price: text(710, 108, 310, 40, 30, 'right'),
        note: text(60, 1126, 620, 130, 30),
        credit: text(60, 1272, 620, 26, 18),
      },
      palette: box(710, 1126, 310, 56),
    }),
    '16:9': (n) => ({
      pieces: [box(60, 60, 720, 960), ...divide(820, 640, n - 1, 30).map(([x, w]) => box(x, 60, w, 620))],
      text: {
        title: text(820, 720, 640, 150, 144),
        season: text(1500, 64, 360, 30, 22, 'right'),
        price: text(1500, 108, 360, 40, 30, 'right'),
        note: text(820, 896, 640, 120, 28),
        credit: text(1500, 996, 360, 26, 18, 'right'),
      },
      palette: box(1500, 624, 360, 56),
    }),
  },
  stack: {
    '4:5': (n) => ({
      pieces: divide(60, 1230, n, 30).map(([y, h]) => box(60, y, 600, h)),
      text: {
        title: text(700, 48, 320, 240, 112),
        season: text(700, 300, 320, 30, 22),
        note: text(700, 520, 320, 420, 30),
        price: text(700, 1120, 320, 40, 30),
        credit: text(700, 1264, 320, 26, 18),
      },
      palette: box(700, 1180, 320, 56),
    }),
    '16:9': (n) => ({
      pieces: divide(60, 1320, n, 30).map(([x, w]) => box(x, 60, w, 960)),
      text: {
        title: text(1430, 48, 430, 300, 144),
        season: text(1430, 360, 430, 30, 22),
        note: text(1430, 500, 430, 320, 30),
        price: text(1430, 856, 430, 40, 30),
        credit: text(1430, 996, 430, 26, 18),
      },
      palette: box(1430, 916, 430, 56),
    }),
  },
  split: {
    '4:5': (n) => ({
      pieces:
        n === 4
          ? [box(0, 0, 539, 569), box(541, 0, 539, 569), box(0, 571, 539, 569), box(541, 571, 539, 569)]
          : [box(0, 0, 539, 1140), ...divide(0, 1140, n - 1, 2).map(([y, h]) => box(541, y, 539, h))],
      text: {
        title: text(60, 1168, 500, 96, 88),
        season: text(60, 1282, 500, 30, 22),
        note: text(600, 1180, 420, 66, 22),
        price: text(800, 1282, 220, 30, 26, 'right'),
        credit: text(600, 1286, 200, 26, 18),
      },
      palette: box(600, 1256, 420, 14),
    }),
    '16:9': (n) => ({
      pieces: divide(0, 1920, n, 2).map(([x, w]) => box(x, 0, w, 840)),
      text: {
        title: text(60, 872, 620, 130, 120),
        season: text(60, 1014, 620, 30, 22),
        note: text(760, 884, 640, 110, 28),
        price: text(1460, 884, 400, 40, 30, 'right'),
        credit: text(1460, 1014, 400, 26, 18, 'right'),
      },
      palette: box(1460, 944, 400, 40),
    }),
  },
  moodboard: {
    '4:5': (n) => ({
      pieces: [
        box(90, 200, 520, 660, -2),
        box(560, 130, 430, 480, 2.5),
        box(600, 640, 400, 440, -1.5),
        box(130, 790, 400, 330, 1.5),
        box(430, 560, 270, 290, 4),
        box(800, 520, 210, 230, -5),
      ].slice(0, n),
      text: {
        title: text(60, 44, 480, 110, 104),
        season: text(660, 64, 360, 30, 22, 'right'),
        note: text(60, 1166, 600, 90, 28),
        price: text(700, 1166, 320, 40, 30, 'right'),
        credit: text(60, 1276, 600, 26, 18),
      },
      palette: box(700, 1236, 320, 56),
    }),
    '16:9': (n) => ({
      pieces: [
        box(90, 130, 560, 760, -2),
        box(590, 70, 470, 560, 2),
        box(1010, 160, 480, 620, -1.5),
        box(560, 590, 480, 360, 1.5),
        box(1400, 480, 400, 400, 3),
        box(930, 690, 270, 270, -4),
      ].slice(0, n),
      text: {
        title: text(1500, 44, 360, 260, 120, 'right'),
        season: text(1500, 320, 360, 30, 22, 'right'),
        note: text(60, 984, 760, 70, 26),
        price: text(1460, 940, 400, 40, 30, 'right'),
        credit: text(900, 1010, 400, 26, 18),
      },
      palette: box(1460, 996, 400, 40),
    }),
  },
};

export function getLayout(id: TemplateId, format: Format, count: number): Layout {
  const { min, max } = LIMITS[id];
  if (count < min || count > max) throw new RangeError(`${id} needs ${min}-${max} pieces, got ${count}`);
  return BUILDERS[id][format](count);
}

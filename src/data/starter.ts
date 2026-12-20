import { extractPaletteFromBlob, processGarmentImage } from '../lib/images';
import { getLayout, SIZE } from '../lib/layouts';
import { formatINR } from '../lib/money';
import type { BoardNode, Category, Garment, Look, Occasion, Silhouette } from '../types';
import { getMeta, put, putImage, setMeta } from '../store/db';

interface StarterSpec {
  id: string;
  file: string;
  name: string;
  category: Category;
  silhouette: Silhouette;
  fabricGuess: string;
  gsm: number | null;
  warmth: 'light' | 'mid' | 'heavy';
  occasions: Occasion[];
  price: number;
  swatchHex: string;
  stylingNote: string;
}

export const STARTER_SPECS: StarterSpec[] = [
  {
    id: 'starter-01',
    file: '01-waxed-jacket.jpg',
    name: 'Boxy Waxed Cropped Jacket',
    category: 'Outerwear',
    silhouette: 'Boxy',
    fabricGuess: 'Waxed cotton canvas',
    gsm: 340,
    warmth: 'mid',
    occasions: ['Gallery Night', 'Street', 'Everyday'],
    price: 6800,
    swatchHex: '#4F5540',
    stylingNote: 'Cropped length stops at the waist; pair with wide trousers.',
  },
  {
    id: 'starter-02',
    file: '02-wool-overcoat.jpg',
    name: 'Long Wool Overcoat',
    category: 'Outerwear',
    silhouette: 'Tailored',
    fabricGuess: 'Wool melton',
    gsm: 620,
    warmth: 'heavy',
    occasions: ['Gallery Night', 'Runway'],
    price: 12500,
    swatchHex: '#2F3136',
    stylingNote: 'Long line anchors narrow black trousers or a crisp shirt.',
  },
  {
    id: 'starter-03',
    file: '03-poplin-shirt.jpg',
    name: 'Oversized Poplin Shirt',
    category: 'Tops',
    silhouette: 'Relaxed',
    fabricGuess: 'Cotton poplin',
    gsm: 120,
    warmth: 'light',
    occasions: ['Gallery Night', 'Everyday'],
    price: 2400,
    swatchHex: '#F0EDE6',
    stylingNote: 'Wear unbuttoned over a black tee or tucked into tailored wool.',
  },
  {
    id: 'starter-04',
    file: '04-ribbed-knit.jpg',
    name: 'Cropped Ribbed Knit',
    category: 'Tops',
    silhouette: 'Cropped',
    fabricGuess: 'Merino rib',
    gsm: 280,
    warmth: 'mid',
    occasions: ['Gallery Night', 'Street'],
    price: 2900,
    swatchHex: '#8D4834',
    stylingNote: 'Short rib hem meets high-rise brown wool without bunching.',
  },
  {
    id: 'starter-05',
    file: '05-boxy-tee.jpg',
    name: 'Heavyweight Boxy Tee',
    category: 'Tops',
    silhouette: 'Boxy',
    fabricGuess: 'Cotton jersey',
    gsm: 260,
    warmth: 'light',
    occasions: ['Street', 'Everyday'],
    price: 1400,
    swatchHex: '#1D1E21',
    stylingNote: 'Structured collar holds its shape under open outerwear.',
  },
  {
    id: 'starter-06',
    file: '06-wide-trousers.jpg',
    name: 'Pleated Wide-Leg Trousers',
    category: 'Bottoms',
    silhouette: 'Wide-Leg',
    fabricGuess: 'Wool blend',
    gsm: 240,
    warmth: 'mid',
    occasions: ['Gallery Night', 'Runway'],
    price: 3800,
    swatchHex: '#5A4638',
    stylingNote: 'Full break works best under cropped jackets and chunky soles.',
  },
  {
    id: 'starter-07',
    file: '07-selvedge-denim.jpg',
    name: 'Relaxed Selvedge Denim',
    category: 'Bottoms',
    silhouette: 'Relaxed',
    fabricGuess: 'Selvedge denim',
    gsm: 460,
    warmth: 'mid',
    occasions: ['Street', 'Everyday'],
    price: 4200,
    swatchHex: '#24344D',
    stylingNote: 'Heavy indigo weave balances soft knits and tan suede.',
  },
  {
    id: 'starter-08',
    file: '08-black-trousers.jpg',
    name: 'Tapered Black Trousers',
    category: 'Bottoms',
    silhouette: 'Tailored',
    fabricGuess: 'Tropical wool',
    gsm: 230,
    warmth: 'light',
    occasions: ['Gallery Night', 'Runway'],
    price: 3600,
    swatchHex: '#191A1D',
    stylingNote: 'Clean taper lets oversized coats and shirts carry the volume.',
  },
  {
    id: 'starter-09',
    file: '09-leather-derby.jpg',
    name: 'Leather Derby Shoes',
    category: 'Footwear',
    silhouette: 'Tailored',
    fabricGuess: 'Calf leather',
    gsm: null,
    warmth: 'mid',
    occasions: ['Gallery Night', 'Runway', 'Everyday'],
    price: 4200,
    swatchHex: '#151517',
    stylingNote: 'Matte black sole grounds warm browns and olive canvas.',
  },
  {
    id: 'starter-10',
    file: '10-suede-boots.jpg',
    name: 'Suede Chelsea Boots',
    category: 'Footwear',
    silhouette: 'Tailored',
    fabricGuess: 'Suede',
    gsm: null,
    warmth: 'mid',
    occasions: ['Street', 'Everyday'],
    price: 4900,
    swatchHex: '#A67B52',
    stylingNote: 'Warm tan suede lifts dark indigo denim and charcoal wool.',
  },
  {
    id: 'starter-11',
    file: '11-canvas-tote.jpg',
    name: 'Natural Canvas Tote',
    category: 'Accessories',
    silhouette: 'Relaxed',
    fabricGuess: 'Cotton canvas',
    gsm: 400,
    warmth: 'light',
    occasions: ['Street', 'Everyday'],
    price: 900,
    swatchHex: '#DFD8C8',
    stylingNote: 'Unbleached ecru breaks up monochrome black or olive looks.',
  },
  {
    id: 'starter-12',
    file: '12-wool-scarf.jpg',
    name: 'Brushed Wool Scarf',
    category: 'Accessories',
    silhouette: 'Relaxed',
    fabricGuess: 'Brushed wool',
    gsm: 300,
    warmth: 'heavy',
    occasions: ['Gallery Night', 'Everyday'],
    price: 1600,
    swatchHex: '#B8956A',
    stylingNote: 'Camel texture softens dark wool coats and structured jackets.',
  },
];

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

async function createPlaceholderBlobs(
  name: string,
  hex: string,
): Promise<{ fullBlob: Blob; thumbBlob: Blob; width: number; height: number }> {
  const w = 1080;
  const h = 1350;
  const make = async (tw: number, th: number): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, tw, th);

    ctx.fillStyle = isLightHex(hex) ? '#111111' : '#F5F3EE';
    const fontSize = Math.round(tw * 0.068);
    ctx.font = `400 ${fontSize}px "Instrument Serif", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const words = name.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (ctx.measureText(next).width > tw * 0.76 && current) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);

    const lineH = fontSize * 1.15;
    const startY = th / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, idx) => ctx.fillText(line, tw / 2, startY + idx * lineH));

    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Placeholder encode failed'))), 'image/jpeg', 0.9),
    );
  };

  const fullBlob = await make(w, h);
  const thumbBlob = await make(384, 480);
  return { fullBlob, thumbBlob, width: w, height: h };
}

export function buildDemoLook(garments: Garment[]): Look {
  const demoIds = ['starter-01', 'starter-04', 'starter-06', 'starter-09'];
  const demoPieces = demoIds
    .map((id) => garments.find((g) => g.id === id))
    .filter((g): g is Garment => Boolean(g));
  const layout = getLayout('split', '4:5', demoPieces.length);
  const total = demoPieces.reduce((sum, g) => sum + (g.price ?? 0), 0);

  const garmentNodes: BoardNode[] = demoPieces.map((g, i) => {
    const box = layout.pieces[i];
    return {
      id: `demo-node-${g.id}`,
      type: 'garment',
      garmentId: g.id,
      fit: 'cover',
      x: box.x + box.w / 2,
      y: box.y + box.h / 2,
      w: box.w,
      h: box.h,
      rotation: box.rotation ?? 0,
    };
  });

  const textEntries: Array<{ role: keyof typeof layout.text; text: string; auto: boolean }> = [
    { role: 'title', text: 'LOOK 01', auto: false },
    { role: 'season', text: 'WINTER 2026', auto: false },
    {
      role: 'note',
      text: 'The cropped jacket ends at the waistband, so the wide leg reads longer.',
      auto: false,
    },
    { role: 'price', text: formatINR(total), auto: true },
    { role: 'credit', text: 'DRAPE STUDIO', auto: false },
  ];

  const textNodes: BoardNode[] = textEntries.map((entry) => {
    const slot = layout.text[entry.role];
    return {
      id: `demo-text-${entry.role}`,
      type: 'text',
      role: entry.role,
      text: entry.text,
      size: slot.size,
      align: slot.align,
      auto: entry.auto,
      x: slot.x + slot.w / 2,
      y: slot.y + slot.h / 2,
      w: slot.w,
      h: slot.h,
      rotation: slot.rotation ?? 0,
    };
  });

  const paletteNode: BoardNode = {
    id: 'demo-palette',
    type: 'palette',
    x: layout.palette.x + layout.palette.w / 2,
    y: layout.palette.y + layout.palette.h / 2,
    w: layout.palette.w,
    h: layout.palette.h,
    rotation: 0,
  };

  return {
    id: 'look-01',
    order: 0,
    name: 'Look 01',
    format: '4:5',
    background: 'paper',
    template: 'split',
    anchorId: 'starter-01',
    nodes: [...garmentNodes, paletteNode, ...textNodes],
    updatedAt: Date.now(),
  };
}

export async function seedStarterWardrobe(): Promise<{ garments: Garment[]; looks: Look[] }> {
  const alreadySeeded = await getMeta<boolean>('seededStarter');
  if (alreadySeeded) {
    return { garments: [], looks: [] };
  }

  const now = Date.now();
  const garments: Garment[] = [];

  for (let i = 0; i < STARTER_SPECS.length; i++) {
    const spec = STARTER_SPECS[i];
    const imageId = `${spec.id}-full`;
    const thumbId = `${spec.id}-thumb`;

    let fullBlob: Blob;
    let thumbBlob: Blob;
    let width = SIZE['4:5'].w;
    let height = SIZE['4:5'].h;
    let palette = [spec.swatchHex];

    try {
      const res = await fetch(`/starter/${spec.file}`);
      const contentType = res.headers.get('content-type') ?? '';
      if (res.ok && contentType.startsWith('image/')) {
        const rawBlob = await res.blob();
        const processed = await processGarmentImage(rawBlob);
        fullBlob = processed.fullBlob;
        thumbBlob = processed.thumbBlob;
        width = processed.width;
        height = processed.height;
        palette = processed.palette.length > 0 ? processed.palette : [spec.swatchHex];
      } else {
        const ph = await createPlaceholderBlobs(spec.name, spec.swatchHex);
        fullBlob = ph.fullBlob;
        thumbBlob = ph.thumbBlob;
        width = ph.width;
        height = ph.height;
        const extracted = await extractPaletteFromBlob(fullBlob).catch(() => null);
        if (extracted && extracted.palette.length > 0) palette = extracted.palette;
      }
    } catch {
      const ph = await createPlaceholderBlobs(spec.name, spec.swatchHex);
      fullBlob = ph.fullBlob;
      thumbBlob = ph.thumbBlob;
      width = ph.width;
      height = ph.height;
    }

    await putImage(imageId, fullBlob);
    await putImage(thumbId, thumbBlob);

    const garment: Garment = {
      id: spec.id,
      name: spec.name,
      category: spec.category,
      silhouette: spec.silhouette,
      fabricGuess: spec.fabricGuess,
      warmth: spec.warmth,
      occasions: spec.occasions,
      stylingNote: spec.stylingNote,
      palette,
      price: spec.price,
      gsm: spec.gsm,
      imageId,
      originalImageId: imageId,
      thumbId,
      imageW: width,
      imageH: height,
      cleanup: 'original',
      tagSource: 'starter',
      editedFields: [],
      createdAt: now + i,
    };

    garments.push(garment);
    await put('garments', garment);
  }

  const demoLook = buildDemoLook(garments);
  await put('looks', demoLook);
  await setMeta('seededStarter', true);
  await setMeta('schemaVersion', 2);

  return { garments, looks: [demoLook] };
}

export async function upgradeStarterPhotos(existingGarments: Garment[]): Promise<Garment[]> {
  const version = (await getMeta<number>('schemaVersion')) ?? 1;
  if (version >= 2) return existingGarments;

  const specMap = new Map(STARTER_SPECS.map((s) => [s.id, s]));
  const updated: Garment[] = [];

  for (const g of existingGarments) {
    const spec = specMap.get(g.id);
    if (!spec) {
      updated.push(g);
      continue;
    }

    try {
      const res = await fetch(`/starter/${spec.file}`);
      const contentType = res.headers.get('content-type') ?? '';
      if (res.ok && contentType.startsWith('image/')) {
        const rawBlob = await res.blob();
        const processed = await processGarmentImage(rawBlob);
        await putImage(g.imageId, processed.fullBlob);
        await putImage(g.thumbId, processed.thumbBlob);
        const next: Garment = {
          ...g,
          imageW: processed.width,
          imageH: processed.height,
          palette: processed.palette.length > 0 ? processed.palette : g.palette,
        };
        await put('garments', next);
        updated.push(next);
        continue;
      }
    } catch {
      // Keep existing garment if offline
    }
    updated.push(g);
  }

  await setMeta('schemaVersion', 2);
  return updated;
}

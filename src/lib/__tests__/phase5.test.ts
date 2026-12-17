import { describe, expect, it } from 'vitest';
import { arrangeLookWithTemplate, getTemplateAvailability } from '../arrange';
import { getLookPaletteSwatches } from '../nodeProps';
import { fitTextToBox } from '../textFit';
import type { Garment, Look } from '../../types';

const monoMeasure = (text: string, size: number) => text.length * size * 0.6;

describe('fitTextToBox', () => {
  it('shrinks fontSize down to 70% before truncating with ellipsis', () => {
    const short = fitTextToBox('LOOK 01', 100, 600, 120, 'serif', 1.0, monoMeasure);
    expect(short.fontSize).toBe(100);
    expect(short.truncated).toBe(false);

    const long = fitTextToBox(
      'This is an extraordinarily long editorial stylist note that keeps going well past the available height of the text box so it must shrink and then truncate with an ellipsis.',
      40,
      200,
      60,
      'serif',
      1.2,
      monoMeasure,
    );
    expect(long.fontSize).toBe(28); // 70% of 40
    expect(long.truncated).toBe(true);
    expect(long.text.endsWith('…')).toBe(true);
  });
});

describe('arrangeLookWithTemplate', () => {
  const garments: Garment[] = [
    {
      id: 'g-shoe',
      name: 'Leather Derby',
      category: 'Footwear',
      silhouette: 'Tailored',
      fabricGuess: 'Leather',
      warmth: 'mid',
      occasions: ['Gallery Night'],
      stylingNote: 'Note',
      palette: ['#111111'],
      price: 4200,
      gsm: null,
      imageId: 'i1',
      originalImageId: 'i1',
      thumbId: 't1',
      imageW: 800,
      imageH: 1000,
      cleanup: 'original',
      tagSource: 'starter',
      editedFields: [],
      createdAt: 1,
    },
    {
      id: 'g-coat',
      name: 'Waxed Jacket',
      category: 'Outerwear',
      silhouette: 'Boxy',
      fabricGuess: 'Cotton',
      warmth: 'mid',
      occasions: ['Street'],
      stylingNote: 'Note',
      palette: ['#5A4638', '#5C4739'], // within deltaE < 10
      price: 6800,
      gsm: 340,
      imageId: 'i2',
      originalImageId: 'i2',
      thumbId: 't2',
      imageW: 800,
      imageH: 1000,
      cleanup: 'original',
      tagSource: 'starter',
      editedFields: [],
      createdAt: 2,
    },
  ];

  it('checks template piece limits and preserves user text while sorting categories', () => {
    expect(getTemplateAvailability('hero', 4).enabled).toBe(false);
    expect(getTemplateAvailability('hero', 4).reason).toContain('2–3 pieces');
    expect(getTemplateAvailability('moodboard', 4).enabled).toBe(true);

    const look: Look = {
      id: 'l-1',
      order: 0,
      name: 'Look 01',
      format: '4:5',
      background: 'paper',
      template: null,
      anchorId: null,
      nodes: [
        { id: 'n-shoe', type: 'garment', garmentId: 'g-shoe', x: 100, y: 100, w: 300, h: 400, rotation: 0, fit: 'cover' },
        { id: 'n-coat', type: 'garment', garmentId: 'g-coat', x: 500, y: 100, w: 300, h: 400, rotation: 0, fit: 'cover' },
        { id: 'n-note', type: 'text', role: 'note', text: 'Custom user note', x: 100, y: 900, w: 300, h: 80, rotation: 0, size: 24, align: 'left', auto: false },
      ],
      updatedAt: 1,
    };

    const arranged = arrangeLookWithTemplate(look, garments, 'hero');
    expect(arranged.template).toBe('hero');
    const garmentNodes = arranged.nodes.filter((n) => n.type === 'garment');
    expect(garmentNodes[0].garmentId).toBe('g-coat'); // Outerwear comes before Footwear
    const noteNode = arranged.nodes.find((n) => n.type === 'text' && n.role === 'note');
    expect(noteNode && noteNode.type === 'text' ? noteNode.text : '').toBe('Custom user note');
    expect(arranged.nodes.some((n) => n.type === 'palette')).toBe(true);

    const swatches = getLookPaletteSwatches(arranged, garments, 5);
    expect(swatches).toEqual(['#5A4638', '#111111']);
  });
});

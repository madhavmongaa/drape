import { describe, expect, it } from 'vitest';
import { mergeAiTags, validateAiOutfit } from '../aiClient';
import type { Garment } from '../../types';

function makeGarment(overrides: Partial<Garment>): Garment {
  return {
    id: 'g-1',
    name: 'Waxed Cropped Jacket',
    category: 'Outerwear',
    silhouette: 'Boxy',
    fabricGuess: 'Waxed cotton',
    warmth: 'mid',
    occasions: ['Gallery Night'],
    stylingNote: 'Note',
    palette: ['#5A4638'],
    price: 6800,
    gsm: 340,
    imageId: 'i',
    originalImageId: 'i',
    thumbId: 't',
    imageW: 800,
    imageH: 1000,
    cleanup: 'original',
    tagSource: 'local',
    editedFields: [],
    createdAt: 1,
    ...overrides,
  };
}

const wardrobe: Garment[] = [
  makeGarment({ id: 'outer-1', category: 'Outerwear', price: 6800 }),
  makeGarment({ id: 'top-1', category: 'Tops', price: 2400 }),
  makeGarment({ id: 'bot-1', category: 'Bottoms', price: 3800 }),
  makeGarment({ id: 'bot-2', category: 'Bottoms', price: 3600 }),
  makeGarment({ id: 'shoe-1', category: 'Footwear', price: 4200 }),
];

describe('mergeAiTags', () => {
  it('merges AI tags without overwriting user-edited fields', () => {
    const local = makeGarment({
      name: 'My Custom Jacket',
      editedFields: ['name'],
    });
    const merged = mergeAiTags(local, {
      name: 'AI Jacket Name',
      category: 'Outerwear',
      silhouette: 'Cropped',
      fabricGuess: 'Heavy cotton canvas',
      warmth: 'heavy',
      occasions: ['Gallery Night', 'Street'],
      stylingNote: 'Pair with wide wool trousers.',
    });

    expect(merged.name).toBe('My Custom Jacket');
    expect(merged.fabricGuess).toBe('Heavy cotton canvas');
    expect(merged.tagSource).toBe('gemini');
  });
});

describe('validateAiOutfit', () => {
  it('accepts valid outfit and rejects invented ids, repeated categories, missing anchor, or over-budget', () => {
    const valid = validateAiOutfit(
      {
        title: 'Rainy Opening',
        pieceIds: ['outer-1', 'top-1', 'bot-1', 'shoe-1'],
        proportion: 'Short jacket.',
        colour: 'Earthy brown.',
        context: 'Handles rain.',
      },
      wardrobe,
      'outer-1',
      18000,
    );
    expect(valid).not.toBeNull();
    expect(valid?.totalPrice).toBe(17200);

    const invented = validateAiOutfit(
      {
        title: 'Fake',
        pieceIds: ['outer-1', 'top-1', 'bot-1', 'missing-99'],
        proportion: 'p',
        colour: 'c',
        context: 'x',
      },
      wardrobe,
      null,
      null,
    );
    expect(invented).toBeNull();

    const duplicateCat = validateAiOutfit(
      {
        title: 'Two Bottoms',
        pieceIds: ['outer-1', 'bot-1', 'bot-2', 'shoe-1'],
        proportion: 'p',
        colour: 'c',
        context: 'x',
      },
      wardrobe,
      null,
      null,
    );
    expect(duplicateCat).toBeNull();

    const overBudget = validateAiOutfit(
      {
        title: 'Expensive',
        pieceIds: ['outer-1', 'top-1', 'bot-1', 'shoe-1'],
        proportion: 'p',
        colour: 'c',
        context: 'x',
      },
      wardrobe,
      null,
      10000,
    );
    expect(overBudget).toBeNull();
  });
});

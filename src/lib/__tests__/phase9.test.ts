import { describe, expect, it } from 'vitest';
import { DrapeFileSchema } from '../drapeFile';
import { buildSharePayload, parseShareHash } from '../shareLink';
import type { Garment, Look } from '../../types';

describe('shareLink & drapeFile security', () => {
  it('buildSharePayload skips empty looks and strips uploaded photos', () => {
    const garments: Garment[] = [
      {
        id: 'starter-01',
        name: 'Waxed Jacket',
        category: 'Outerwear',
        silhouette: 'Boxy',
        fabricGuess: 'Cotton',
        warmth: 'mid',
        occasions: ['Gallery Night'],
        stylingNote: 'Note',
        palette: ['#4F5540'],
        price: 6800,
        gsm: 340,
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
        id: 'upload-1',
        name: 'Uploaded Tee',
        category: 'Tops',
        silhouette: 'Boxy',
        fabricGuess: 'Jersey',
        warmth: 'light',
        occasions: ['Everyday'],
        stylingNote: '',
        palette: ['#111111'],
        price: 1200,
        gsm: null,
        imageId: 'i2',
        originalImageId: 'i2',
        thumbId: 't2',
        imageW: 800,
        imageH: 1000,
        cleanup: 'original',
        tagSource: 'local',
        editedFields: [],
        createdAt: 2,
      },
    ];

    const looks: Look[] = [
      {
        id: 'l-empty',
        order: 0,
        name: 'Empty Look',
        format: '4:5',
        background: 'paper',
        template: null,
        anchorId: null,
        nodes: [],
        updatedAt: 1,
      },
      {
        id: 'l-1',
        order: 1,
        name: 'Look 01',
        format: '4:5',
        background: 'paper',
        template: null,
        anchorId: null,
        nodes: [
          { id: 'n1', type: 'garment', garmentId: 'starter-01', x: 540, y: 675, w: 300, h: 400, rotation: 0, fit: 'cover' },
          { id: 'n2', type: 'garment', garmentId: 'upload-1', x: 200, y: 200, w: 200, h: 300, rotation: 0, fit: 'cover' },
        ],
        updatedAt: 1,
      },
    ];

    const { payload, uploadedPhotoCount } = buildSharePayload(looks, garments);
    expect(payload.looks).toHaveLength(1);
    expect(uploadedPhotoCount).toBe(1);
    expect(payload.uploaded[0].name).toBe('Uploaded Tee');
  });

  it('rejects broken share hashes and unsafe data URLs in drape files', async () => {
    const broken = await parseShareHash('#s=not_valid_compressed_data', []);
    expect('error' in broken).toBe(true);

    const unsafeFile = DrapeFileSchema.safeParse({
      format: 'drape',
      version: 1,
      garments: [],
      looks: [],
      images: {
        bad: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      },
    });
    expect(unsafeFile.success).toBe(false);
  });
});

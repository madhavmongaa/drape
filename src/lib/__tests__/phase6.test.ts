import { describe, expect, it } from 'vitest';
import { formatExportFilename } from '../exportBoard';

describe('exportBoard', () => {
  it('formats clean export filenames', () => {
    expect(formatExportFilename('Look 01')).toBe('drape-look-01.png');
    expect(formatExportFilename('Gallery Night — Delhi')).toBe('drape-gallery-night-delhi.png');
    expect(formatExportFilename('   ')).toBe('drape-look.png');
  });
});

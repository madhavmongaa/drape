import Konva from 'konva';

export async function ensureFonts(): Promise<void> {
  const sample = 'LOOK 01 ₹18,000 –';
  await Promise.all([
    document.fonts.load('400 64px "Instrument Serif"', sample),
    document.fonts.load('400 24px "Inter Variable"', sample),
    document.fonts.load('400 24px "JetBrains Mono Variable"', sample),
  ]);
}

export async function renderPng(
  width: number,
  height: number,
  draw: (layer: Konva.Layer) => void,
): Promise<Blob> {
  await ensureFonts();
  const container = document.createElement('div');
  const stage = new Konva.Stage({ container, width, height });
  try {
    const layer = new Konva.Layer();
    stage.add(layer);
    draw(layer);
    layer.draw();
    const canvas = stage.toCanvas({ pixelRatio: 1 });
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
    );
  } finally {
    stage.destroy();
  }
}

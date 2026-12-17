import type { TagResult } from '../../server/schemas';
import { putImage } from '../store/db';
import type { Garment } from '../types';
import { analyzeGarmentPhoto } from './aiClient';
import { processGarmentImage } from './images';
import { guessLocalTags } from './localTags';
import { isHeicFile, validateUploadFiles } from './upload';

export interface UploadProgress {
  current: number;
  total: number;
  filename: string;
}

export interface UploadBatchCallbacks {
  aiTaggingEnabled?: boolean;
  onProgress: (progress: UploadProgress | null) => void;
  onGarmentReady: (garment: Garment) => void;
  onAiTagsReady?: (garmentId: string, tags: TagResult) => void;
  onNotice: (message: string) => void;
}

export async function processUploadBatch(
  rawFiles: File[],
  { aiTaggingEnabled = true, onProgress, onGarmentReady, onAiTagsReady, onNotice }: UploadBatchCallbacks,
): Promise<void> {
  const { accepted, errors } = validateUploadFiles(rawFiles);
  if (errors.length > 0) {
    onNotice(errors[0]);
  }
  if (accepted.length === 0) {
    onProgress(null);
    return;
  }

  const total = accepted.length;
  for (let i = 0; i < total; i++) {
    const file = accepted[i];
    onProgress({ current: i + 1, total, filename: file.name });

    try {
      const processed = await processGarmentImage(file);
      const id = crypto.randomUUID();
      const originalImageId = `orig-${id}`;
      const imageId = `img-${id}`;
      const thumbId = `thumb-${id}`;

      await putImage(originalImageId, processed.fullBlob);
      await putImage(imageId, processed.fullBlob);
      await putImage(thumbId, processed.thumbBlob);

      const tags = guessLocalTags(file.name);
      const garment: Garment = {
        ...tags,
        id,
        palette: processed.palette,
        price: null,
        gsm: null,
        imageId,
        originalImageId,
        thumbId,
        imageW: processed.width,
        imageH: processed.height,
        cleanup: 'original',
        tagSource: 'local',
        editedFields: [],
        createdAt: Date.now(),
      };

      onGarmentReady(garment);

      if (aiTaggingEnabled && onAiTagsReady) {
        void analyzeGarmentPhoto(processed.fullBlob).then((aiTags) => {
          if (aiTags) onAiTagsReady(garment.id, aiTags);
        });
      }
    } catch {
      if (isHeicFile(file)) {
        onNotice("This browser can't open HEIC photos. Convert it to JPG first.");
      } else {
        onNotice(`${file.name} couldn't be opened as an image. Use JPG, PNG or WebP.`);
      }
    }

    // Yield between files so the UI stays responsive on mobile and large batches
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  onProgress(null);
}

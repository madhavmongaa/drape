export const MAX_UPLOAD_FILES = 20;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const ACCEPTED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ACCEPTED_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;
const HEIC_EXT = /\.(heic|heif)$/i;

export function isHeicFile(file: File): boolean {
  return (
    file.type === 'image/heic' ||
    file.type === 'image/heif' ||
    HEIC_EXT.test(file.name)
  );
}

export function isAcceptedImageFile(file: File): boolean {
  if (file.type && ACCEPTED_MIME.has(file.type.toLowerCase())) return true;
  if (!file.type && ACCEPTED_EXT.test(file.name)) return true;
  return isHeicFile(file);
}

export interface ValidatedUploadBatch {
  accepted: File[];
  errors: string[];
}

export function validateUploadFiles(files: File[]): ValidatedUploadBatch {
  const errors: string[] = [];
  let candidates = files;

  if (candidates.length > MAX_UPLOAD_FILES) {
    errors.push(`Only the first ${MAX_UPLOAD_FILES} files were queued.`);
    candidates = candidates.slice(0, MAX_UPLOAD_FILES);
  }

  const accepted: File[] = [];
  for (const file of candidates) {
    if (!isAcceptedImageFile(file)) {
      errors.push(`${file.name} is not an image. Use JPG, PNG or WebP.`);
      continue;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      errors.push(`${file.name} is larger than 25 MB. Resize it first.`);
      continue;
    }
    accepted.push(file);
  }

  return { accepted, errors };
}

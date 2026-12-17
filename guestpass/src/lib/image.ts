export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // PRD constraint: 10MB

/**
 * Re-encode an image in the browser before upload: caps size at 1600px and,
 * because it is redrawn on a canvas, drops EXIF metadata such as the GPS position of the photo.
 */
export async function prepareImage(file: File, maxDim = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (JPEG, PNG or WebP).');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Images can be up to 10MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process this image.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process this image.'))), 'image/jpeg', 0.82),
  );
}

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { badRequest, notFound } from '../utils/errors.js';

const dir = path.join(env.STORAGE_DIR, 'vehicles');
export const uploadImage = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } }).single('image');

/** Decodes and re-encodes the upload: drops EXIF/GPS and anything hidden in the file. */
export async function storeImage(file) {
  if (!file) throw badRequest('Choose an image to upload.', 'NO_FILE');
  let output;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 40_000_000 });
    if (!['jpeg', 'png', 'webp'].includes((await image.metadata()).format)) throw new Error('format');
    output = await image.rotate().resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw badRequest('Upload a valid JPG, PNG or WebP image.', 'INVALID_IMAGE');
  }
  await fs.mkdir(dir, { recursive: true });
  const name = `${crypto.randomUUID()}.webp`;
  await fs.writeFile(path.join(dir, name), output);
  return name;
}
export const removeImage = (name) => (name ? fs.rm(path.join(dir, path.basename(name)), { force: true }) : null);
export function sendImage(res, name) {
  if (!name) throw notFound('Image');
  res.set({ 'Cache-Control': 'private, max-age=300', 'Content-Type': 'image/webp' });
  res.sendFile(path.basename(name), { root: dir });
}

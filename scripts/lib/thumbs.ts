/// <reference types="node" />
// Tumnaglar för korten (brief 97): ~540 px bred JPEG (mozjpeg, kvalitet 78),
// samma proportion som originalet. Används av seed och images:thumbs; Edge
// Function import-feed gör samma sak vid inläsning (källans storleksparameter
// eller WASM).
import sharp from 'sharp';

/** Tumnagelns bredd i px (ett kort i masonry är ~180 pt, alltså ~540 px på 3x). */
export const THUMB_WIDTH = 540;
const QUALITY = 78;

/** Skalar ned bilden till THUMB_WIDTH (aldrig upp) och kodar som JPEG. */
export async function makeThumb(input: Buffer | Uint8Array): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toBuffer();
}

/** Tumnagelns sökväg bredvid originalet: products/<slug>/1.jpg → products/<slug>/1-thumb.jpg. */
export function thumbKey(originalKey: string): string {
  return originalKey.replace(/\.[a-z0-9]+$/i, '') + '-thumb.jpg';
}

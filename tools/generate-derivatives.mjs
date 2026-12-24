// Regenerates the committed AVIF derivatives in public/images/opt/ from the PNG masters.
// sharp is only needed here, so it is not a project dependency:
//   npm install --no-save sharp && node tools/generate-derivatives.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  COLLECTION_WIDTHS,
  HERO_WIDTHS,
  PHONE_WIDTHS,
  PRODUCT_WIDTHS,
  ROOM_WIDTHS,
} from '../src/lib/image-widths.js';

const IMAGES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images');
const OUT = path.join(IMAGES, 'opt');
const AVIF = { quality: 52, effort: 6, chromaSubsampling: '4:4:4' };

// At widths up to 480px the 520px-tall hero only ever shows the middle 480x520 of the picture.
const HERO_CROP = { left: 577, top: 0, width: 1246, height: 1350 };

// The phone hero is the largest paint of the home page and has to fit in one network round trip.
const HERO_PHONE_AVIF = { ...AVIF, quality: 48 };

const jobs = [];
const add = (file, name, widths, { extract, avif = AVIF } = {}) => {
  for (const width of widths) jobs.push({ file, out: `${name}-${width}.avif`, width, extract, avif });
};

add('hero.png', 'hero', HERO_WIDTHS);
add('hero.png', 'hero-crop', [PHONE_WIDTHS.hero], { extract: HERO_CROP, avif: HERO_PHONE_AVIF });
add('collection-header.png', 'collection-header', COLLECTION_WIDTHS);
add('room-preview.png', 'room-preview', ROOM_WIDTHS);
add('logo.png', 'logo', [128]); // Also copied to src/, where the server inlines it.
for (const file of fs.readdirSync(path.join(IMAGES, 'products')).sort()) {
  add(`products/${file}`, path.basename(file, '.png'), [...PRODUCT_WIDTHS, PHONE_WIDTHS.large]);
}

fs.mkdirSync(OUT, { recursive: true });
const wanted = new Set(jobs.map((job) => job.out));
for (const file of fs.readdirSync(OUT)) if (!wanted.has(file)) fs.unlinkSync(path.join(OUT, file));
let bytes = 0;
const worker = async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    let image = sharp(path.join(IMAGES, job.file));
    if (job.extract) image = image.extract(job.extract);
    const { size } = await image.resize({ width: job.width }).avif(job.avif).toFile(path.join(OUT, job.out));
    bytes += size;
  }
};
await Promise.all([worker(), worker(), worker(), worker()]);
console.log(`Wrote AVIF derivatives: ${(bytes / 1024).toFixed(0)} KB`);

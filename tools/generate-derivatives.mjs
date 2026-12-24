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

// Files for phones are shown at twice their CSS size or denser, where finer quantisation cannot be seen (over 43 dB PSNR
// against the masters), and they are the ones that matter on slow connections.
const PHONE_AVIF = { ...AVIF, quality: 44, effort: 9 };

// At widths up to 480px the 520px-tall hero only ever shows the middle 480x520 of the picture.
const HERO_CROP = { left: 577, top: 0, width: 1246, height: 1350 };

const jobs = [];
const add = (file, name, widths, { phone = [], extract } = {}) => {
  for (const width of new Set([...widths, ...phone])) {
    const avif = phone.includes(width) ? PHONE_AVIF : AVIF;
    jobs.push({ file, out: `${name}-${width}.avif`, width, extract, avif });
  }
};

add('hero.png', 'hero', HERO_WIDTHS);
add('hero.png', 'hero-crop', [], { phone: [PHONE_WIDTHS.hero], extract: HERO_CROP });
add('collection-header.png', 'collection-header', COLLECTION_WIDTHS, { phone: [PHONE_WIDTHS.collection] });
add('room-preview.png', 'room-preview', ROOM_WIDTHS, { phone: [PHONE_WIDTHS.room] });
add('logo.png', 'logo', [128]); // Also copied to src/, where the server inlines it.
for (const file of fs.readdirSync(path.join(IMAGES, 'products')).sort()) {
  add(`products/${file}`, path.basename(file, '.png'), PRODUCT_WIDTHS, {
    phone: [PHONE_WIDTHS.card, PHONE_WIDTHS.large],
  });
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

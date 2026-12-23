// Deterministic procedural image generator for Terra & Kiln.
// Produces 48 product renders, a hero, a room preview and a collection header.
// Run with: node tools/generate-assets.mjs [--only=slug]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMAGE_DIR = path.join(ROOT, 'public', 'images');
const PRODUCT_DIR = path.join(IMAGE_DIR, 'products');

/* ------------------------------------------------------------------ */
/* deterministic randomness                                            */
/* ------------------------------------------------------------------ */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2(x, y, seed) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* precomputed smooth noise tile (deterministic) */
const NOISE_SIZE = 256;
const NOISE_TILE = new Float32Array(NOISE_SIZE * NOISE_SIZE);
{
  const rand = mulberry32(987654321);
  for (let i = 0; i < NOISE_TILE.length; i += 1) NOISE_TILE[i] = rand();
}
function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const x0 = xi & (NOISE_SIZE - 1);
  const y0 = yi & (NOISE_SIZE - 1);
  const x1 = (x0 + 1) & (NOISE_SIZE - 1);
  const y1 = (y0 + 1) & (NOISE_SIZE - 1);
  const a = NOISE_TILE[y0 * NOISE_SIZE + x0];
  const b = NOISE_TILE[y0 * NOISE_SIZE + x1];
  const c = NOISE_TILE[y1 * NOISE_SIZE + x0];
  const d = NOISE_TILE[y1 * NOISE_SIZE + x1];
  const top = a + (b - a) * sx;
  const bot = c + (d - c) * sx;
  return top + (bot - top) * sy;
}

const FINE_TILE = 64;
const FINE = new Float32Array(FINE_TILE * FINE_TILE);
{
  const rand = mulberry32(11223344);
  for (let i = 0; i < FINE.length; i += 1) FINE[i] = rand();
}
function fineGrain(x, y) {
  return FINE[(y % FINE_TILE) * FINE_TILE + (x % FINE_TILE)];
}

/* ------------------------------------------------------------------ */
/* PNG encoder                                                         */
/* ------------------------------------------------------------------ */

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePNG(width, height, rgb) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    const src = y * width * 3;
    Buffer.from(rgb.buffer, rgb.byteOffset + src, width * 3).copy(raw, y * stride + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------------------------------------------ */
/* painting helpers                                                    */
/* ------------------------------------------------------------------ */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function blend(buf, width, x, y, r, g, b, alpha) {
  if (alpha <= 0) return;
  const i = (y * width + x) * 3;
  if (alpha >= 1) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    return;
  }
  buf[i] = buf[i] + (r - buf[i]) * alpha;
  buf[i + 1] = buf[i + 1] + (g - buf[i + 1]) * alpha;
  buf[i + 2] = buf[i + 2] + (b - buf[i + 2]) * alpha;
}

const PALETTES = {
  terracotta: [181, 86, 47],
  oat: [208, 190, 159],
  sage: [128, 143, 112],
  charcoal: [64, 62, 58],
  sand: [216, 191, 152],
  cream: [234, 221, 196],
  rust: [158, 72, 42],
  stone: [164, 156, 144],
};

function derivePalette(hexOrColor, seed) {
  const base = Array.isArray(hexOrColor) ? hexOrColor.slice() : PALETTES[hexOrColor] || PALETTES.sand;
  const rand = mulberry32(seed);
  const shift = (rand() - 0.5) * 14;
  const color = base.map((c, i) => Math.max(0, Math.min(255, c + shift * (i === 0 ? 1 : i === 1 ? 0.7 : 0.4))));
  return {
    base: color,
    light: color.map((c) => Math.min(255, c * 1.18 + 10)),
    dark: color.map((c) => c * 0.62),
    deep: color.map((c) => c * 0.42),
    interior: color.map((c) => c * 0.78),
  };
}

function drawBackdrop(buf, width, height, options) {
  const { seed, top = [239, 231, 218], bottom = [222, 208, 189], light = 1, grain = 2.4, floor = null } = options;
  const cx = width * (0.32 + (hash2(seed, 1, 7) - 0.5) * 0.16);
  const cy = height * 0.16;
  const lightR = Math.max(width, height) * 0.85;
  const floorY = floor == null ? height * 1.2 : height * floor;

  for (let y = 0; y < height; y += 1) {
    const v = y / height;
    const mottle = (noise2(y * 0.012, 13.7) - 0.5) * 10;
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const wallT = clamp01(v * 0.9 + (noise2(x * 0.004, y * 0.004) - 0.5) * 0.16);
      let r = mix(top[0], bottom[0], wallT);
      let g = mix(top[1], bottom[1], wallT);
      let b = mix(top[2], bottom[2], wallT);

      const dx = (x - cx) / lightR;
      const dy = (y - cy) / lightR;
      const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) ** 2 * 26 * light;
      r += glow;
      g += glow * 0.94;
      b += glow * 0.82;

      const grainV = (fineGrain(x, y) - 0.5) * grain;
      r += grainV + mottle;
      g += grainV + mottle;
      b += grainV + mottle * 0.9;

      if (v > floorY) {
        const ft = smoothstep(floorY, floorY + 0.05, v);
        const wood = noise2(x * 0.02, y * 0.015);
        r = mix(r, 100 + wood * 34, ft * 0.66);
        g = mix(g, 78 + wood * 26, ft * 0.66);
        b = mix(b, 58 + wood * 20, ft * 0.66);
      }

      const vx = (u - 0.5) * 2;
      const vy = (v - 0.5) * 2;
      const vig = 1 - 0.16 * (vx * vx + vy * vy);
      buf[(y * width + x) * 3] = clamp01((r * vig) / 255) * 255;
      buf[(y * width + x) * 3 + 1] = clamp01((g * vig) / 255) * 255;
      buf[(y * width + x) * 3 + 2] = clamp01((b * vig) / 255) * 255;
    }
  }
}

function drawShadow(buf, width, height, cx, cy, rx, ry, strength, seed) {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(width - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(height - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d >= 1) continue;
      const a = (1 - d) ** 1.6 * strength * (0.92 + hash2(x >> 3, y >> 3, seed) * 0.16);
      blend(buf, width, x, y, 48, 38, 30, a);
    }
  }
}

const PROFILES = {
  bellyVase(t) {
    const belly = 0.36 + 0.64 * Math.sin(Math.PI * Math.pow(t, 0.92));
    const neck = 1 - 0.34 * smoothstep(0.6, 0.94, t);
    const rim = 1 + 0.16 * smoothstep(0.96, 1, t);
    const foot = t < 0.04 ? 0.82 : 1;
    return belly * neck * rim * foot * 0.98;
  },
  bottle(t) {
    const body = 0.34 + 0.66 * Math.sin(Math.PI * Math.min(1, t * 1.72));
    const neck = 1 - 0.55 * smoothstep(0.44, 0.72, t);
    const rim = 1 + 0.14 * smoothstep(0.95, 1, t);
    return body * neck * rim * 0.96;
  },
  bud(t) {
    const body = 0.44 + 0.56 * Math.sin(Math.PI * Math.pow(t, 0.72));
    const neck = 1 - 0.26 * smoothstep(0.5, 0.9, t);
    return body * neck;
  },
  bowl(t) {
    const body = 0.42 + 0.58 * Math.pow(t, 0.62);
    return t < 0.035 ? body * 0.78 : body;
  },
  mug(t) {
    return 0.86 + 0.14 * Math.sin(Math.PI * t) - (t < 0.04 ? 0.08 : 0);
  },
  plate(t) {
    return 0.92 + 0.08 * Math.sin(Math.PI * t);
  },
  pot(t) {
    return 0.7 + 0.3 * Math.pow(t, 0.5) + (t > 0.93 ? 0.06 : 0);
  },
  orb(t) {
    return 0.38 + 0.62 * Math.sin(Math.PI * Math.pow(t, 0.8));
  },
  slab(t) {
    return 0.55 + 0.45 * Math.sin(Math.PI * Math.pow(t, 0.6));
  },
};

const CATEGORY_SHAPES = {
  vases: ['bellyVase', 'bottle', 'bud'],
  tableware: ['bowl', 'mug', 'plate'],
  planters: ['pot', 'orb'],
  sculptural: ['slab', 'orb', 'bottle'],
};

function drawRim(buf, width, height, cx, topY, rx, ry, palette, open) {
  const x0 = Math.max(0, Math.floor(cx - rx - 2));
  const x1 = Math.min(width - 1, Math.ceil(cx + rx + 2));
  const y0 = Math.max(0, Math.floor(topY - ry - 2));
  const y1 = Math.min(height - 1, Math.ceil(topY + ry + 2));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - topY) / ry;
      const d = nx * nx + ny * ny;
      if (d > 1.05) continue;
      const edge = smoothstep(1.05, 0.86, d);
      if (open) {
        const shade =
          0.5 + 0.34 * clamp01(-ny * 0.5 + 0.5) + (fineGrain(x >> 1, y >> 1) - 0.5) * 0.12;
        blend(
          buf,
          width,
          x,
          y,
          palette.interior[0] * shade,
          palette.interior[1] * shade,
          palette.interior[2] * shade,
          edge,
        );
        const ring = smoothstep(0.78, 0.98, d) * (1 - smoothstep(1.0, 1.05, d));
        if (ring > 0) {
          blend(buf, width, x, y, palette.light[0], palette.light[1], palette.light[2], ring * 0.55);
        }
      } else {
        blend(buf, width, x, y, palette.light[0], palette.light[1], palette.light[2], edge * 0.7);
      }
    }
  }
}

function drawVessel(buf, width, height, opts) {
  const {
    cx,
    bottomY,
    bodyHeight,
    bodyWidth,
    shape = 'bellyVase',
    palette,
    seed,
    open = false,
    handle = false,
    tilt = 0,
  } = opts;
  const profile = PROFILES[shape] || PROFILES.bellyVase;
  const halfW = bodyWidth / 2;
  const topY = bottomY - bodyHeight;
  const lightX = -0.52;
  const lightY = -0.32;
  const lightZ = 0.79;

  for (let y = Math.max(0, Math.floor(topY)); y <= Math.min(height - 1, Math.ceil(bottomY)); y += 1) {
    const t = clamp01((bottomY - y) / bodyHeight);
    const r = profile(t);
    const half = halfW * r;
    if (half <= 0) continue;
    const edgeX = Math.ceil(half) + 2;
    for (let x = Math.max(0, Math.floor(cx - edgeX)); x <= Math.min(width - 1, Math.ceil(cx + edgeX)); x += 1) {
      let dx = x - cx;
      if (tilt) dx -= (t - 0.5) * tilt * halfW * 0.03;
      const dist = Math.abs(dx);
      const cover = smoothstep(half + 1.2, half - 1.2, dist);
      if (cover <= 0) continue;

      const u = Math.max(-1, Math.min(1, dx / half));
      const nz = Math.sqrt(Math.max(0, 1 - u * u));
      const diffuse = Math.max(0, u * lightX + nz * lightZ + lightY * -0.2);
      let shade = 0.36 + 0.78 * diffuse;

      const flick = noise2(x * 0.014 + seed * 0.0003, y * 0.006) - 0.5;
      const streak = noise2(x * 0.05, y * 0.0022 + 9.3) - 0.5;
      shade *= 1 + flick * 0.16 + streak * 0.1;

      const ridge = Math.sin(t * 120 + noise2(x * 0.02, 4.2) * 5) * 0.012;
      shade += ridge;

      const spec = Math.pow(Math.max(0, u * -0.4 + nz * 0.72), 22) * 0.34;
      const rimGlow = smoothstep(0.88, 0.99, t) * 0.12;
      const baseDark = (1 - smoothstep(0.0, 0.12, t)) * 0.22;

      let rC = palette.base[0] * shade + spec * 255 + rimGlow * 150;
      let gC = palette.base[1] * shade + spec * 246 + rimGlow * 145;
      let bC = palette.base[2] * shade + spec * 232 + rimGlow * 132;
      rC *= 1 - baseDark;
      gC *= 1 - baseDark;
      bC *= 1 - baseDark;

      const speck = hash2(x, y, seed);
      if (speck > 0.9978) {
        rC *= 0.82;
        gC *= 0.8;
        bC *= 0.78;
      } else if (speck < 0.0012) {
        rC += 14;
        gC += 13;
        bC += 11;
      }

      blend(buf, width, x, y, clamp01(rC / 255) * 255, clamp01(gC / 255) * 255, clamp01(bC / 255) * 255, cover);
    }
  }

  if (handle) {
    const hx = cx + halfW * 0.86;
    const hy = bottomY - bodyHeight * 0.56;
    const rx = halfW * 0.5;
    const ry = bodyHeight * 0.19;
    for (let y = Math.floor(hy - ry - 8); y <= Math.ceil(hy + ry + 8); y += 1) {
      for (let x = Math.floor(hx - rx - 6); x <= Math.ceil(hx + rx + 12); x += 1) {
        const nx = (x - hx) / rx;
        const ny = (y - hy) / ry;
        const d = Math.sqrt(nx * nx + ny * ny);
        if (d < 0.68 || d > 1.04) continue;
        if (nx < -0.55) continue;
        const shade = 0.46 + 0.4 * clamp01(0.5 - nx * 0.4) + Math.sin(ny * 2.2) * 0.03;
        blend(
          buf,
          width,
          x,
          y,
          clamp01((palette.base[0] * shade) / 255) * 255,
          clamp01((palette.base[1] * shade) / 255) * 255,
          clamp01((palette.base[2] * shade) / 255) * 255,
          0.96,
        );
      }
    }
  }

  const topR = profile(1) * halfW;
  const rimRy = Math.max(3, topR * (open ? 0.14 : 0.05));
  drawRim(buf, width, height, cx, topY + rimRy, topR, rimRy, palette, open);
}

function drawLeaf(buf, width, height, anchorX, anchorY, length, leafWidth, angle, color, seed) {
  const dirX = Math.sin(angle);
  const dirY = -Math.cos(angle);
  const extent = length + leafWidth;
  const x0 = Math.max(0, Math.floor(anchorX - extent));
  const x1 = Math.min(width - 1, Math.ceil(anchorX + extent));
  const y0 = Math.max(0, Math.floor(anchorY - extent));
  const y1 = Math.min(height - 1, Math.ceil(anchorY + extent));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - anchorX;
      const dy = y - anchorY;
      const along = dx * dirX + dy * dirY;
      const perp = dx * -dirY + dy * dirX;
      if (along < 0 || along > length) continue;
      const s = along / length;
      const halfWidth = Math.sin(Math.PI * Math.pow(s, 0.86)) * leafWidth * 0.5;
      const cover = smoothstep(halfWidth + 1, halfWidth - 1, Math.abs(perp));
      if (cover <= 0) continue;
      const vein = 1 - Math.abs(perp) / Math.max(1, halfWidth);
      const shade = 0.62 + vein * 0.3 + (fineGrain(x, y) - 0.5) * 0.12;
      const tint = hash2(x >> 2, y >> 2, seed) * 0.08;
      blend(
        buf,
        width,
        x,
        y,
        clamp01((color[0] * shade * (1 + tint)) / 255) * 255,
        clamp01((color[1] * shade * (1 + tint)) / 255) * 255,
        clamp01((color[2] * shade * (1 + tint)) / 255) * 255,
        cover,
      );
    }
  }
}

function drawPlant(buf, width, height, baseX, baseY, scale, seed) {
  const rand = mulberry32(seed ^ 0x51ed270b);
  const stems = 7 + Math.floor(rand() * 3);
  for (let i = 0; i < stems; i += 1) {
    const angle = (i / stems - 0.5) * 1.15 + (rand() - 0.5) * 0.28;
    const length = scale * (0.72 + rand() * 0.42);
    const leafWidth = scale * (0.16 + rand() * 0.1);
    const color = [74 + rand() * 30, 106 + rand() * 34, 62 + rand() * 22];
    drawLeaf(buf, width, height, baseX + (rand() - 0.5) * scale * 0.12, baseY, length, leafWidth, angle, color, seed + i);
  }
  for (let i = 0; i < 3; i += 1) {
    const angle = (i - 1) * 0.55 + (rand() - 0.5) * 0.2;
    drawLeaf(
      buf,
      width,
      height,
      baseX,
      baseY,
      scale * (0.5 + rand() * 0.2),
      scale * 0.14,
      angle,
      [96 + rand() * 20, 122 + rand() * 20, 74 + rand() * 16],
      seed + 40 + i,
    );
  }
}

function drawBranch(buf, width, height, baseX, baseY, length, seed) {
  const rand = mulberry32(seed ^ 0x2f6a11);
  const stems = 3;
  for (let i = 0; i < stems; i += 1) {
    const angle = (i / stems - 0.5) * 0.62 + (rand() - 0.5) * 0.16;
    const dirX = Math.sin(angle);
    const dirY = -Math.cos(angle);
    const l = length * (0.78 + rand() * 0.3);
    const steps = Math.ceil(l);
    for (let s = 0; s < steps; s += 1) {
      const x = Math.round(baseX + dirX * s + Math.sin(s * 0.05) * 9);
      const y = Math.round(baseY + dirY * s);
      const thick = s < steps * 0.45 ? 2 : 1;
      for (let tx = -thick; tx <= thick; tx += 1) {
        if (x + tx < 0 || y < 0 || x + tx >= width || y >= height) continue;
        blend(buf, width, x + tx, y, 92, 72, 52, 0.92);
      }
      if (s === steps - 1) {
        for (let bx = -5; bx <= 5; bx += 1) {
          for (let by = -10; by <= 2; by += 1) {
            if (bx * bx / 26 + by * by / 110 > 1) continue;
            const px = x + bx;
            const py = y + by;
            if (px < 0 || py < 0 || px >= width || py >= height) continue;
            blend(buf, width, px, py, 150, 122, 88, 0.9);
          }
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* scenes                                                              */
/* ------------------------------------------------------------------ */

function newBuffer(width, height) {
  return new Uint8Array(width * height * 3);
}

function drawProductScene(product) {
  const width = 1400;
  const height = 1400;
  const buf = newBuffer(width, height);
  const seed = hashString(product.slug);
  const palette = derivePalette(product.colorway, seed);
  drawBackdrop(buf, width, height, {
    seed,
    top: [240, 233, 221],
    bottom: [219, 204, 185],
    floor: 0.74,
    grain: PRODUCT_GRAIN,
  });

  const shape = CATEGORY_SHAPES[product.category][seed % CATEGORY_SHAPES[product.category].length];
  const heightFactor = {
    bellyVase: 0.56,
    bottle: 0.62,
    bud: 0.34,
    bowl: 0.3,
    mug: 0.38,
    plate: 0.13,
    pot: 0.38,
    orb: 0.4,
    slab: 0.44,
  }[shape];
  const widthFactor = {
    bellyVase: 0.46,
    bottle: 0.4,
    bud: 0.28,
    bowl: 0.56,
    mug: 0.4,
    plate: 0.56,
    pot: 0.44,
    orb: 0.44,
    slab: 0.48,
  }[shape];
  const bodyWidth = width * widthFactor * (0.94 + (seed % 13) * 0.008);
  const bodyHeight = height * heightFactor * (0.94 + (seed % 7) * 0.012);
  const bottomY = height * 0.79;
  const cx = width * 0.5;
  const isOpen = ['bowl', 'pot', 'bellyVase', 'bottle'].includes(shape);

  drawShadow(buf, width, height, cx, bottomY + 4, bodyWidth * 0.62, height * 0.028, 0.3, seed);

  drawVessel(buf, width, height, {
    cx,
    bottomY,
    bodyHeight,
    bodyWidth,
    shape,
    palette,
    seed,
    open: isOpen,
    handle: shape === 'mug',
    tilt: 0,
  });

  if (product.category === 'planters') {
    drawPlant(buf, width, height, cx, bottomY - bodyHeight * 0.92, height * 0.21, seed);
  } else if (product.category === 'vases') {
    drawBranch(buf, width, height, cx, bottomY - bodyHeight * 0.97, height * 0.2, seed);
  }

  return { width, height, buf };
}

function drawHeroScene() {
  const width = 2400;
  const height = 1350;
  const buf = newBuffer(width, height);
  const seed = 5150;
  drawBackdrop(buf, width, height, {
    seed,
    top: [246, 239, 227],
    bottom: [214, 196, 172],
    floor: 0.7,
    grain: HERO_GRAIN,
    light: 1.35,
  });

  const shelfY = height * 0.7;
  const entries = [
    { x: 0.44, h: 0.46, w: 0.12, color: 'terracotta', shape: 'bellyVase', open: true },
    { x: 0.57, h: 0.36, w: 0.1, color: 'oat', shape: 'bowl', open: true },
    { x: 0.66, h: 0.5, w: 0.12, color: 'charcoal', shape: 'bottle', open: true },
    { x: 0.77, h: 0.3, w: 0.11, color: 'sage', shape: 'pot', open: true, plant: true },
    { x: 0.87, h: 0.1, w: 0.11, color: 'sand', shape: 'plate', open: false },
  ];

  for (const entry of entries) {
    const cx = width * entry.x;
    const bodyHeight = height * entry.h;
    const bottomY = shelfY + 8;
    const palette = derivePalette(entry.color, hashString(entry.color + entry.shape));
    drawShadow(buf, width, height, cx, bottomY + 4, width * entry.w * 0.44, height * 0.018, 0.3, seed);
    drawVessel(buf, width, height, {
      cx,
      bottomY,
      bodyHeight,
      bodyWidth: width * entry.w,
      shape: entry.shape,
      palette,
      seed: seed + Math.floor(cx),
      open: entry.open,
      handle: false,
    });
    if (entry.plant) {
      drawPlant(buf, width, height, cx, bottomY - bodyHeight * 0.9, height * 0.15, seed + 8);
    }
  }

  return { width, height, buf };
}

function drawRoomScene() {
  const width = 1600;
  const height = 1200;
  const buf = newBuffer(width, height);
  const seed = 771;
  drawBackdrop(buf, width, height, {
    seed,
    top: [243, 236, 224],
    bottom: [206, 189, 166],
    floor: 0.66,
    grain: ROOM_GRAIN,
  });

  const tableY = height * 0.78;

  for (let y = Math.floor(height * 0.66); y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const streak = noise2(x * 0.018, y * 0.05) * 0.18;
      const base = [122 + streak * 50, 92 + streak * 36, 68 + streak * 28];
      blend(buf, width, x, y, base[0], base[1], base[2], 0.55 * smoothstep(height * 0.64, height * 0.72, y));
    }
  }

  const frameX = width * 0.16;
  const frameY = height * 0.2;
  for (let y = Math.floor(frameY); y < frameY + 260; y += 1) {
    for (let x = Math.floor(frameX); x < frameX + 200; x += 1) {
      const edge = x < frameX + 12 || x > frameX + 188 || y < frameY + 12 || y > frameY + 248;
      blend(buf, width, x, y, edge ? 74 : 220, edge ? 60 : 208, edge ? 48 : 186, 0.9);
    }
  }

  const vasePalette = derivePalette('terracotta', 4242);
  drawShadow(buf, width, height, width * 0.56, tableY + 6, 200, 34, 0.34, seed);
  drawVessel(buf, width, height, {
    cx: width * 0.56,
    bottomY: tableY + 2,
    bodyHeight: 430,
    bodyWidth: 300,
    shape: 'bellyVase',
    palette: vasePalette,
    seed,
    open: true,
  });
  drawBranch(buf, width, height, width * 0.56, tableY - 420, 240, seed + 5);

  const potPalette = derivePalette('sage', 991);
  drawShadow(buf, width, height, width * 0.72, tableY + 4, 120, 24, 0.3, seed + 9);
  drawVessel(buf, width, height, {
    cx: width * 0.72,
    bottomY: tableY,
    bodyHeight: 210,
    bodyWidth: 210,
    shape: 'pot',
    palette: potPalette,
    seed: seed + 1,
    open: true,
  });
  drawPlant(buf, width, height, width * 0.72, tableY - 200, 150, seed + 12);

  drawShadow(buf, width, height, width * 0.4, tableY + 2, 150, 22, 0.26, seed + 4);
  drawVessel(buf, width, height, {
    cx: width * 0.4,
    bottomY: tableY,
    bodyHeight: 150,
    bodyWidth: 220,
    shape: 'bowl',
    palette: derivePalette('cream', 17),
    seed: seed + 3,
    open: true,
  });

  return { width, height, buf };
}

function drawLogoScene() {
  const width = 128;
  const height = 128;
  const buf = newBuffer(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (x - 64) / 54;
      const dy = (y - 64) / 54;
      const edge = 1 - smoothstep(0.86, 1, Math.sqrt(dx * dx + dy * dy));
      const base = [251, 246, 237];
      blend(buf, width, x, y, base[0], base[1], base[2], 1);
      if (edge < 1) {
        blend(buf, width, x, y, 228, 217, 200, (1 - edge) * 0.9);
      }
    }
  }
  const seed = 909;
  const palette = derivePalette('terracotta', seed);
  drawVessel(buf, width, height, {
    cx: 64,
    bottomY: 96,
    bodyHeight: 64,
    bodyWidth: 46,
    shape: 'bellyVase',
    palette,
    seed,
    open: true,
  });
  return { width, height, buf };
}

function drawCollectionScene() {
  const width = 1400;
  const height = 1400;
  const buf = newBuffer(width, height);
  const seed = 3312;
  drawBackdrop(buf, width, height, {
    seed,
    top: [244, 237, 226],
    bottom: [208, 191, 168],
    floor: 0.75,
    grain: COLLECTION_GRAIN,
  });

  const floorY = height * 0.78;
  const items = [
    { x: 0.2, h: 0.38, w: 0.16, color: 'cream', shape: 'bottle' },
    { x: 0.4, h: 0.32, w: 0.2, color: 'terracotta', shape: 'bellyVase' },
    { x: 0.6, h: 0.24, w: 0.18, color: 'sage', shape: 'bowl' },
    { x: 0.79, h: 0.34, w: 0.16, color: 'charcoal', shape: 'orb' },
  ];
  for (const item of items) {
    const cx = width * item.x;
    const palette = derivePalette(item.color, hashString(item.color + item.shape));
    drawShadow(buf, width, height, cx, floorY + 4, width * item.w * 0.4, height * 0.02, 0.3, seed);
    drawVessel(buf, width, height, {
      cx,
      bottomY: floorY,
      bodyHeight: height * item.h,
      bodyWidth: width * item.w,
      shape: item.shape,
      palette,
      seed: seed + Math.floor(cx),
      open: true,
    });
  }

  return { width, height, buf };
}

/* ------------------------------------------------------------------ */
/* main                                                                */
/* ------------------------------------------------------------------ */

const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length) : null;
const PRODUCT_GRAIN = 3.2 * 0.085;
const HERO_GRAIN = 2.4 * 0.25;
const ROOM_GRAIN = 2.6 * 0.46;
const COLLECTION_GRAIN = 3 * 0.1;
const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'products.json'), 'utf8'));

fs.mkdirSync(PRODUCT_DIR, { recursive: true });

function writeScene(name, scene, targetDir) {
  const { width, height, buf } = scene;
  const png = encodePNG(width, height, buf);
  const file = path.join(targetDir, name);
  fs.writeFileSync(file, png);
  console.log(`${name.padEnd(32)} ${width}x${height}  ${(png.length / 1024).toFixed(1)} KB`);
  return png.length;
}

const started = Date.now();
let productBytes = 0;
let count = 0;
for (const product of products) {
  if (only && product.slug !== only) continue;
  productBytes += writeScene(`${product.slug}.png`, drawProductScene(product), PRODUCT_DIR);
  count += 1;
}

if (!only) {
  writeScene('hero.png', drawHeroScene(), IMAGE_DIR);
  writeScene('room-preview.png', drawRoomScene(), IMAGE_DIR);
  writeScene('collection-header.png', drawCollectionScene(), IMAGE_DIR);
  writeScene('logo.png', drawLogoScene(), IMAGE_DIR);
}

console.log(
  `\nRendered ${count} product image(s), ${(productBytes / 1024 / 1024).toFixed(1)} MB total in ${(
    (Date.now() - started) /
    1000
  ).toFixed(1)}s`,
);

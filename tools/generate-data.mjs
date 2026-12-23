// Generates deterministic seed data for the Terra & Kiln storefront.
// Run with: node tools/generate-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'server', 'data');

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

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const CATEGORIES = [
  { id: 'vases', label: 'Vases' },
  { id: 'tableware', label: 'Tableware' },
  { id: 'planters', label: 'Planters' },
  { id: 'sculptural', label: 'Sculptural' },
];

const NAMES = {
  vases: [
    'Terracotta Vessel',
    'Ash Glaze Bottle Vase',
    'Sandstone Bud Vase',
    'Celadon Ridge Vase',
    'Chalk Slip Pitcher',
    'Ochre Double-Handle Vase',
    'Smoke Fired Cylinder Vase',
    'Oatmeal Faceted Vase',
    'Rust Belt Moon Jar',
    'Wild Clay Taper Vase',
    'Moss Drip Bud Vase',
    'Cinder Tall Vase',
  ],
  tableware: [
    'Speckled Breakfast Bowl',
    'River Stone Plate',
    'Wheel-Thrown Mug',
    'Fig & Ash Serving Platter',
    'Dune Cereal Bowl',
    'Clay Cup Pair',
    'Ridgeline Dinner Plate',
    'Ember Side Plate',
    'Hearth Mug',
    'Slate Pour-Over Set',
    'Garden Salad Bowl',
    'Cove Espresso Cup',
  ],
  planters: [
    'Pebble Planter',
    'Terra Cylinder Planter',
    'Sand Dune Pot',
    'Mossy Footed Planter',
    'Ochre Hanging Planter',
    'Ridged Herb Pot',
    'Stoneware Bonsai Tray',
    'Ash Wide Planter',
    'Clay Orb Planter',
    'Fern Footed Pot',
    'Terrace Windowsill Planter',
    'Wild Grass Planter',
  ],
  sculptural: [
    'Folded Clay Study',
    'Standing Figure No. 3',
    'Loop Sculpture',
    'Ripple Wall Piece',
    'Cairn Object',
    'Coil Study No. 4',
    'Arched Clay Form',
    'Seed Pod Sculpture',
    'Stacked Stones',
    'Crescent Slab',
    'Tide Pool Bowl',
    'Monolith Vessel',
  ],
};

const CLAYS = ['terracotta', 'speckled stoneware', 'grey stoneware', 'porcelain', 'wild clay', 'black mountain clay'];
const GLAZES = ['ash glaze', 'satin celadon', 'ochre slip', 'chalk matte', 'smoke glaze', 'clear gloss', 'moss crawl', 'sand wash'];
const FINISHES = ['matte', 'satin', 'glossy', 'unglazed exterior', 'textured'];
const COLORWAYS = ['terracotta', 'oat', 'sage', 'charcoal', 'sand', 'cream', 'rust', 'stone'];
const BADGES = ['Small batch', 'Studio favorite', 'New glaze', 'One of a kind', 'Made to order', 'Last of batch'];

const REVIEW_AUTHORS = [
  ['Mara Ellison', 'Portland, OR'],
  ['Devon Park', 'Austin, TX'],
  ['Priya Raman', 'Chicago, IL'],
  ['Jonah Fields', 'Asheville, NC'],
  ['Clara Whitmore', 'Brooklyn, NY'],
  ['Elliot Sato', 'Seattle, WA'],
  ['Nadia Okafor', 'Atlanta, GA'],
  ['Tomás Rivera', 'Santa Fe, NM'],
  ['Hana Lindqvist', 'Minneapolis, MN'],
  ['Owen Brandt', 'Denver, CO'],
  ['Iris Calloway', 'Richmond, VA'],
  ['Felix Moreau', 'Montreal, QC'],
  ['June Halvorsen', 'Madison, WI'],
  ['Ravi Malhotra', 'Jersey City, NJ'],
  ['Sofia Marchetti', 'Providence, RI'],
  ['Wren Ashby', 'Berkeley, CA'],
  ['Gabriel Duarte', 'Miami, FL'],
  ['Lena Petrov', 'Columbus, OH'],
  ['Theo Nakamura', 'San Diego, CA'],
  ['Amelia Frost', 'Burlington, VT'],
  ['Marcus Bell', 'Nashville, TN'],
  ['Yara Haddad', 'Dearborn, MI'],
  ['Silas Green', 'Boise, ID'],
  ['Nora Quintero', 'Tucson, AZ'],
];

const REVIEW_TITLES_HIGH = [
  'Even more beautiful in person',
  'The glaze is stunning',
  'A daily ritual piece',
  'Worth every penny',
  'Perfect weight and balance',
  'Exactly what my shelf needed',
  'Bought a second one',
  'Gorgeous craftsmanship',
  'Feels handmade in the best way',
  'My favorite studio purchase',
  'Subtle, warm, and well made',
  'A quiet centerpiece',
  'Lovely texture and finish',
  'Exceeded my expectations',
  'Packaging was impeccable',
];

const REVIEW_TITLES_MID = [
  'Beautiful, with a small caveat',
  'Lovely but slightly smaller than expected',
  'Great piece, slow shipping',
  'Nice glaze variation',
  'Solid everyday piece',
  'Good, not quite perfect',
  'Charming imperfections',
  'Holds up well after a month',
  'Pretty and functional',
];

const REVIEW_BODIES_HIGH = [
  'The proportions are beautiful and the ash glaze catches the morning light in a way photos cannot capture. It has become the piece everyone asks about when they visit.',
  'I have been using this every day for a few weeks now and it still feels special. The rim is comfortable, the base sits flat, and the color is a warm, quiet terracotta.',
  'You can feel the hand of the maker in the small ridges and the slightly uneven lip. It reads as considered rather than sloppy. Shipping was careful and everything arrived intact.',
  'I bought this as a gift and ended up ordering a second for myself. The weight is substantial without being heavy, and the matte finish is exactly as described.',
  'The glaze pooling along the ridges is gorgeous. It looks far more expensive than it was, and it fits perfectly with our other stoneware.',
  'After months of near-daily use there is no crazing, no chipping, and no staining. It has softened slightly in color, which I actually love.',
  'The size is perfect for a few stems from the garden. The foot is stable and the opening holds branches at a nice angle rather than letting them flop.',
  'This is the third piece I have ordered from Terra & Kiln. The consistency is remarkable for handmade work, and each one still has its own character.',
  'Dishwasher safe as promised and it comes out looking the same. The interior glaze is smooth and easy to clean, even after overnight oatmeal.',
  'The clay body has a lovely speckle that only shows up in daylight. It feels earthy without looking rustic or unfinished.',
];

const REVIEW_BODIES_MID = [
  'The piece itself is lovely and the glaze is rich, though it arrived a few days later than the estimate. The studio kept me updated, so I was not worried.',
  'It is a little smaller than I pictured from the dimensions, but it works well on a narrow windowsill. The finish is even and pleasant to hold.',
  'Really nice craftsmanship overall. There is one small pinholed spot on the base that is not visible in use, but worth noting if you are particular.',
  'The color is slightly more muted than the listing photo, closer to oatmeal than cream. Still beautiful, just be aware that screens vary.',
  'I use it mostly for decoration and it does that job beautifully. As a functional piece it is a touch heavy, but that is a matter of preference.',
  'Good weight, good finish, and it sits flat. The rim is a little thicker than I expected, which makes it feel sturdy rather than delicate.',
  'Shipping took about a week longer than quoted, but the piece arrived double boxed and in perfect condition. The glaze variation is really pretty.',
  'A solid everyday piece. Nothing flashy, but it has held up well and looks good on the open shelf.',
];

const SIZE_NOTES = ['Size S', 'Size M', 'Size L', 'Size M', 'Size M', 'Size L', 'Size S'];

const PRODUCT_COPY = {
  vases: [
    'A generous belly, a narrow neck, and a rim that catches the light. Thrown on the wheel in small runs and finished by hand, so no two are quite alike.',
    'Built for a single stem or a full armful of branches. The slightly uneven lip holds stems at a natural angle instead of forcing them upright.',
    'A quiet form that lets the glaze do the talking. Fired slowly to a warm, matte finish with subtle variation across the surface.',
    'A tall, grounding silhouette for mantels and narrow shelves. The foot is weighted to keep tall stems stable.',
  ],
  tableware: [
    'Made to be used every day, not saved for guests. The rim is shaped for comfort and the base is trimmed to sit flat on any table.',
    'A solid, satisfying piece with a soft interior curve that makes food look good. Dishwasher and microwave safe.',
    'Glazed on the inside with an unglazed exterior that warms to the touch. The speckle comes from the clay itself, not a decal.',
    'Stackable, durable, and quietly beautiful. Each piece is trimmed by hand, so expect tiny differences in height and weight.',
  ],
  planters: [
    'A breathable stoneware planter with a generous drainage hole and a matching saucer. Designed for herbs, ferns, and forgiving houseplants.',
    'Cylindrical, grounded, and heavy enough to stay put. The unglazed exterior develops a soft patina with watering.',
    'A wide, shallow form that suits succulents and shallow-rooted ferns. Fired high so it can handle a sunny windowsill.',
    'A footed planter that lifts plants off the surface and lets air move underneath. Includes a hidden drainage tray.',
  ],
  sculptural: [
    'An object-first piece from the studio table. Coiled, paddled and carved by hand, then fired twice for depth.',
    'A study in weight and negative space. Every angle is a little different, which is the point.',
    'A small monument for a shelf or console. The surface is left partly unglazed so the clay body stays visible.',
    'Made slowly from slabs and coils, with a surface that rewards a closer look. Signed and dated on the base.',
  ],
};

const CARE_COPY = [
  'Hand wash with warm water and a soft sponge. Avoid sudden temperature changes.',
  'Dishwasher safe on a gentle cycle. Let it air dry to preserve the glaze.',
  'Wipe clean with a damp cloth. Not intended for oven use.',
  'Rinse before first use. Food safe, microwave safe, and dishwasher safe.',
];

const PRODUCT_TAGS = {
  vases: ['wheel-thrown', 'stoneware', 'glaze', 'interior', 'gift', 'small-batch'],
  tableware: ['tableware', 'food-safe', 'dishwasher-safe', 'everyday', 'stackable', 'gift'],
  planters: ['planter', 'drainage', 'indoor', 'botanical', 'stoneware', 'windowsill'],
  sculptural: ['sculpture', 'collectible', 'one-of-a-kind', 'ceramic', 'shelf', 'gift'],
};

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function colorwayForName(name, rand) {
  const lower = name.toLowerCase();
  if (lower.includes('terracotta') || lower.includes('terra ') || lower.includes('clay') || lower.includes('hearth')) {
    return 'terracotta';
  }
  if (lower.includes('rust') || lower.includes('ember')) return 'rust';
  if (lower.includes('ash') || lower.includes('stone') || lower.includes('slate')) return 'stone';
  if (lower.includes('sand') || lower.includes('dune') || lower.includes('ochre') || lower.includes('sandstone')) {
    return 'sand';
  }
  if (lower.includes('celadon') || lower.includes('moss') || lower.includes('garden') || lower.includes('fern')) {
    return 'sage';
  }
  if (lower.includes('smoke') || lower.includes('cinder')) return 'charcoal';
  if (lower.includes('oat')) return 'oat';
  if (lower.includes('chalk') || lower.includes('cream')) return 'cream';
  return pick(rand, COLORWAYS);
}

function makeProducts() {
  const products = [];
  let featuredRank = 0;

  for (const category of CATEGORIES) {
    const names = NAMES[category.id];
    names.forEach((name, index) => {
      const slug = slugify(name);
      const seed = hashString(slug);
      const rand = mulberry32(seed + 17);
      const priceBase = { vases: 78, tableware: 32, planters: 44, sculptural: 145 }[category.id];
      const price = Math.round((priceBase + rand() * priceBase * 1.3) / 2) * 2 - 1;
      const rating = Math.round((4.2 + rand() * 0.75) * 10) / 10;
      const featured = index < 2 || slug === 'terracotta-vessel';
      const isPrimary = slug === 'terracotta-vessel';
      const totalEdition = 80 + Math.floor(rand() * 9) * 10;
      const sold = Math.floor(totalEdition * (0.18 + rand() * 0.62));
      const reviewCount = 50 + (isPrimary ? 10 : Math.floor(rand() * 6));
      const tags = [...PRODUCT_TAGS[category.id]];
      const glaze = pick(rand, GLAZES);
      const clay = pick(rand, CLAYS);
      const finish = pick(rand, FINISHES);
      const colorway = colorwayForName(name, rand);
      const createdAt = new Date(Date.UTC(2025, 9, 1) + Math.floor(rand() * 420) * 86400000)
        .toISOString()
        .slice(0, 10);

      products.push({
        slug,
        name,
        category: category.id,
        categoryLabel: category.label,
        price,
        compareAtPrice: rand() > 0.72 ? price + Math.round(8 + rand() * 30) : null,
        rating,
        ratingCount: reviewCount,
        reviewCount,
        shortDescription: PRODUCT_COPY[category.id][index % PRODUCT_COPY[category.id].length],
        description: [
          PRODUCT_COPY[category.id][index % PRODUCT_COPY[category.id].length],
          `Thrown and finished in the Terra & Kiln studio in small batches. This run uses ${clay} with a ${glaze} and a ${finish} finish in our ${colorway} colorway.`,
          'Because every piece is made by hand, slight variation in size, glaze pooling, and surface texture is expected and part of the character of the work.',
          CARE_COPY[index % CARE_COPY.length],
        ].join('\n\n'),
        tags: [category.id, ...tags, glaze.replace(/\s+/g, '-'), clay.replace(/\s+/g, '-')],
        colorway,
        materials: { clay, glaze, finish, colorway },
        attributes: {
          heightCm: Math.round((8 + rand() * 26) * 10) / 10,
          widthCm: Math.round((7 + rand() * 18) * 10) / 10,
          weightKg: Math.round((0.3 + rand() * 2.4) * 100) / 100,
          capacityMl: category.id === 'tableware' ? Math.round((180 + rand() * 620) / 10) * 10 : null,
          foodSafe: category.id !== 'sculptural',
          dishwasherSafe: category.id === 'tableware' || category.id === 'vases',
          drainage: category.id === 'planters',
        },
        sizes: [
          { code: 'S', label: 'Small · 14 cm', priceDelta: 0 },
          { code: 'M', label: 'Medium · 20 cm', priceDelta: 18 },
          { code: 'L', label: 'Large · 27 cm', priceDelta: 34 },
        ],
        edition: {
          batch: 12 + Math.floor(rand() * 36),
          total: totalEdition,
          sold,
        },
        image: `/images/products/${slug}.png`,
        badge: pick(rand, BADGES),
        featured,
        featuredRank: featured ? (featuredRank += 1) : null,
        isPrimary,
        isNew: rand() > 0.55,
        createdAt,
        sku: `TK-${category.id.slice(0, 2).toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
      });
    });
  }

  return products;
}

function makeReviews(products) {
  const reviews = [];

  for (const product of products) {
    const seed = hashString(product.slug) ^ 0x9e3779b9;
    const rand = mulberry32(seed);
    const count = product.reviewCount;
    for (let i = 0; i < count; i += 1) {
      const high = i % 7 !== 5;
      const rating = high ? (i % 3 === 0 ? 4 : 5) : 3;
      const useMid = !high || i % 5 === 3;
      const [author, location] = REVIEW_AUTHORS[(i * 7 + product.slug.length) % REVIEW_AUTHORS.length];
      const date = new Date(Date.UTC(2025, 0, 4) + Math.floor(rand() * 700) * 86400000);
      reviews.push({
        id: `${product.slug}-r${String(i + 1).padStart(3, '0')}`,
        productSlug: product.slug,
        author,
        location,
        rating,
        title: useMid
          ? REVIEW_TITLES_MID[i % REVIEW_TITLES_MID.length]
          : REVIEW_TITLES_HIGH[i % REVIEW_TITLES_HIGH.length],
        body: useMid
          ? REVIEW_BODIES_MID[i % REVIEW_BODIES_MID.length]
          : REVIEW_BODIES_HIGH[i % REVIEW_BODIES_HIGH.length],
        date: date.toISOString().slice(0, 10),
        verified: i % 6 !== 0,
        size: SIZE_NOTES[i % SIZE_NOTES.length],
        helpful: Math.floor(rand() * 42),
      });
    }
  }

  reviews.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)));
  return reviews;
}

const products = makeProducts();
const reviews = makeReviews(products);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.writeFileSync(path.join(DATA_DIR, 'products.json'), `${JSON.stringify(products, null, 2)}\n`);
fs.writeFileSync(path.join(DATA_DIR, 'reviews.json'), `${JSON.stringify(reviews, null, 2)}\n`);

const byCategory = products.reduce((acc, product) => {
  acc[product.category] = (acc[product.category] || 0) + 1;
  return acc;
}, {});

console.log(`Wrote ${products.length} products (${JSON.stringify(byCategory)})`);
console.log(`Wrote ${reviews.length} reviews`);

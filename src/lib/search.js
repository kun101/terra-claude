// Fuzzy scoring behind the shop search and the home page pairings.
//
// Every keystroke scores 48 products against ~2,500 reviews, but those reviews only contain a few dozen distinct
// titles and openings. `createSearchIndex` stores each distinct text once, so a query compares against each text
// once and the per-review work is an array lookup.

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[n];
}

function trigrams(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ');
  const set = new Set();
  for (let i = 0; i + 3 <= normalized.length; i += 1) set.add(normalized.slice(i, i + 3));
  return set;
}

function dice(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const gram of small) if (large.has(gram)) shared += 1;
  return (2 * shared) / (a.size + b.size);
}

function interner() {
  const ids = new Map();
  return {
    values: [],
    id(text) {
      let id = ids.get(text);
      if (id === undefined) {
        id = this.values.length;
        ids.set(text, id);
        this.values.push(text);
      }
      return id;
    },
  };
}

/** Serialisable index: distinct review titles and openings, plus the ids each product's reviews refer to. */
export function createSearchIndex(products) {
  const titles = interner();
  const bodies = interner();
  const entries = products.map((product) => ({
    slug: product.slug,
    name: product.name,
    text: `${product.shortDescription} ${product.description}`,
    tags: product.tags,
    colorway: product.colorway,
    rating: product.rating,
    titles: (product.reviews || []).map((review) => titles.id(review.title.toLowerCase())),
    bodies: (product.reviews || []).map((review) => bodies.id(review.body.slice(0, 90))),
  }));
  return { titles: titles.values, bodies: bodies.values, entries };
}

/** Expands an index into the lookup structures that scoring needs. */
export function prepareSearchIndex({ titles, bodies, entries }) {
  const vocabulary = new Set();
  const remember = (word) => {
    const cleaned = word.toLowerCase().replace(/[^a-z]/g, '');
    if (cleaned.length >= 3) vocabulary.add(cleaned);
  };
  for (const entry of entries) {
    entry.name.split(' ').forEach(remember);
    entry.tags.forEach(remember);
  }
  return {
    vocabulary,
    titles,
    titleGrams: titles.map(trigrams),
    bodyGrams: bodies.map(trigrams),
    shortBodyGrams: bodies.map((body) => trigrams(body.slice(0, 80))),
    entries: entries.map((entry) => ({
      ...entry,
      title: entry.name.toLowerCase(),
      haystack: `${entry.name} ${entry.text} ${entry.tags.join(' ')} ${entry.colorway}`.toLowerCase(),
    })),
  };
}

function correctionFor(vocabulary, query) {
  const none = { suggestion: '', corrected: '' };
  if (query.length < 3 || vocabulary.has(query)) return none;
  let best = null;
  let bestDistance = 3;
  for (const word of vocabulary) {
    if (Math.abs(word.length - query.length) > 2) continue;
    const distance = levenshtein(query, word);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = word;
    }
  }
  return best ? { suggestion: `Did you mean “${best}”?`, corrected: best } : none;
}

const byScore = (a, b) => b.score - a.score || a.slug.localeCompare(b.slug);

/** Slugs matching `rawQuery`, best first. An empty query matches everything. */
export function searchCatalog(index, rawQuery) {
  const term = String(rawQuery || '').toLowerCase().trim();
  const scoringTerm = term || 'clay';
  const grams = trigrams(scoringTerm);
  const { suggestion, corrected } = correctionFor(index.vocabulary, term);
  const candidates = [term, corrected]
    .filter(Boolean)
    .map((text) => ({ text, tokens: text.split(/\s+/).filter(Boolean) }));

  const titleDice = index.titleGrams.map((title) => dice(grams, title) * 6);
  const titleDistance = index.titles.map((title) => 2 / (1 + levenshtein(scoringTerm, title)));
  const bodyDice = index.shortBodyGrams.map((body) => dice(grams, body) * 3);

  const rows = index.entries.map((entry) => {
    let score = 0;
    for (const { text, tokens } of candidates) {
      if (entry.haystack.includes(text)) score += 60;
      if (entry.title.includes(text)) score += 80;
      for (const token of tokens) if (entry.haystack.includes(token)) score += 12;
    }
    score += 10 / (1 + levenshtein(scoringTerm, entry.title));
    for (let i = 0; i < entry.titles.length; i += 1) {
      score += titleDice[entry.titles[i]];
      score += titleDistance[entry.titles[i]];
      if (i % 2 === 0) score += bodyDice[entry.bodies[i]];
    }
    return { slug: entry.slug, score };
  });

  const matches = term ? rows.filter((row) => row.score >= 14) : rows;
  return { slugs: matches.sort(byScore).map((row) => row.slug), suggestion };
}

/** Slugs of the products that pair best with `draft`, best first. */
export function rankPairings(index, draft) {
  const term = String(draft || 'clay').toLowerCase().trim() || 'clay';
  const grams = trigrams(term);
  const titleDistance = index.titles.map((title) => 4 / (1 + levenshtein(term, title)));
  const titleDice = index.titleGrams.map((title) => dice(grams, title) * 10);
  const bodyDice = index.bodyGrams.map((body) => dice(grams, body) * 4);

  return index.entries
    .map((entry) => {
      let score = 12 / (1 + levenshtein(term, entry.title));
      for (let i = 0; i < entry.titles.length; i += 1) {
        score += titleDistance[entry.titles[i]];
        score += titleDice[entry.titles[i]];
        score += bodyDice[entry.bodies[i]];
      }
      for (const tag of entry.tags) score += 3 / (1 + levenshtein(term, tag));
      score += entry.rating * 0.4;
      return { slug: entry.slug, score };
    })
    .sort(byScore)
    .map((row) => row.slug);
}

const indexes = new WeakMap();

/** The prepared index for a catalog array, built on first use. */
export function searchIndexFor(catalog) {
  let index = indexes.get(catalog);
  if (!index) {
    index = prepareSearchIndex(createSearchIndex(catalog));
    indexes.set(catalog, index);
  }
  return index;
}

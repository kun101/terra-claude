export function cosineSimilarity(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const value of a.values()) na += value * value;
  for (const value of b.values()) nb += value * value;
  for (const [key, value] of a) {
    const other = b.get(key);
    if (other) dot += value * other;
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function attributeVector(product) {
  const vector = new Map();
  const add = (token, weight) => {
    if (!token) return;
    vector.set(token, (vector.get(token) || 0) + weight);
  };
  add(`category:${product.category}`, 1.5);
  add(`color:${product.colorway}`, 0.9);
  for (const tag of product.tags || []) add(`tag:${tag}`, 1);
  add(`clay:${product.materials?.clay}`, 0.7);
  add(`glaze:${product.materials?.glaze}`, 0.7);
  add(`finish:${product.materials?.finish}`, 0.4);

  for (const review of product.reviews || []) {
    const words = `${review.title} ${review.body.slice(0, 70)}`.toLowerCase().split(/[^a-z]+/);
    for (const word of words) {
      if (word.length > 4) add(`word:${word}`, 0.04);
    }
  }

  return vector;
}

export function computeRelated(catalog, product) {
  if (!product) return [];
  const base = attributeVector(product);
  return catalog
    .filter((item) => item.slug !== product.slug)
    .map((item) => ({ item, score: cosineSimilarity(base, attributeVector(item)) }))
    .sort((a, b) => b.score - a.score || a.item.slug.localeCompare(b.item.slug))
    .slice(0, 4)
    .map((entry) => entry.item);
}

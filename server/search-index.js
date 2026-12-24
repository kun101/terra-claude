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
    price: product.price,
    tags: product.tags,
    colorway: product.colorway,
    rating: product.rating,
    titles: (product.reviews || []).map((review) => titles.id(review.title.toLowerCase())),
    bodies: (product.reviews || []).map((review) => bodies.id(review.body.slice(0, 90))),
  }));
  return { titles: titles.values, bodies: bodies.values, entries };
}

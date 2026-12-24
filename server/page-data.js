import { daysBetween, formatDay, parseDay, timeAgo } from '../src/lib/dates.js';
import { prepareSearchIndex, rankPairings, searchCatalog } from '../src/lib/search.js';
import { TESTIMONIALS, listProducts, productDetail, reviewsFor } from './api.js';
import { createSearchIndex } from './search-index.js';
import { computeRelated } from './similarity.js';

// What each page needs to render: a trimmed, precomputed view of the catalog. The server renders from it, embeds it
// in the HTML for hydration, and serves it under /_data/ for client-side navigation.

const FIRST_REVIEWS = 5;

const catalog = listProducts();
const catalogWithReviews = catalog.map((product) => ({ ...product, reviews: reviewsFor(product.slug) }));

export const searchIndex = createSearchIndex(catalogWithReviews);

const preparedIndex = prepareSearchIndex(searchIndex);
const relevance = new Map(searchCatalog(preparedIndex, '').slugs.map((slug, index) => [slug, index]));

const card = ({ slug, name, badge, categoryLabel, rating, price, compareAtPrice, image }) => ({
  slug,
  name,
  badge,
  categoryLabel,
  rating,
  price,
  compareAtPrice,
  image,
});

function homeData() {
  const featured = catalog
    .filter((product) => product.featured)
    .sort((a, b) => (a.featuredRank ?? 99) - (b.featuredRank ?? 99))
    .slice(0, 5);
  const newest = catalog
    .filter((product) => product.isNew)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 8);
  return {
    slides: (featured.length ? featured : catalog.slice(0, 5)).map((product) => ({
      slug: product.slug,
      name: product.name,
      image: product.image,
      badge: product.badge,
      shortDescription: product.shortDescription,
      rating: product.rating,
      reviewCount: product.reviewCount,
      categoryLabel: product.categoryLabel,
      batch: product.edition.batch,
    })),
    newArrivals: (newest.length ? newest : catalog.slice(0, 8)).map(card),
    pairings: rankPairings(preparedIndex, '').slice(0, 3),
    testimonials: TESTIMONIALS.map(({ id, name, location, quote, rating }) => ({ id, name, location, quote, rating })),
  };
}

function shopData() {
  return {
    products: catalog.map((product) => ({
      ...card(product),
      category: product.category,
      reviewCount: product.reviewCount,
      featured: product.featured,
      featuredRank: product.featuredRank,
      relevance: relevance.get(product.slug),
    })),
  };
}

function productData(slug, now) {
  const detail = productDetail(slug);
  if (!detail) return { error: 404 };
  return {
    ...card(detail),
    category: detail.category,
    sku: detail.sku,
    reviewCount: detail.reviewCount,
    edition: detail.edition,
    description: detail.description.split('\n\n')[0],
    materials: { clay: detail.materials.clay, glaze: detail.materials.glaze, finish: detail.materials.finish },
    sizes: detail.sizes,
    attributes: {
      heightCm: detail.attributes.heightCm,
      widthCm: detail.attributes.widthCm,
      weightKg: detail.attributes.weightKg,
      dishwasherSafe: detail.attributes.dishwasherSafe,
    },
    priceHistory: detail.priceHistory.map(({ label, price, demand }) => ({ label, price, demand })),
    reviewTotal: detail.reviews.length,
    reviews: detail.reviews.slice(0, FIRST_REVIEWS).map((review) => {
      const date = parseDay(review.date);
      return {
        id: review.id,
        author: review.author,
        location: review.location,
        rating: review.rating,
        title: review.title,
        body: review.body,
        date: review.date,
        size: review.size,
        helpful: review.helpful,
        formattedDate: formatDay(date),
        age: timeAgo(date, now),
        daysOwned: daysBetween(date, now),
      };
    }),
    related: computeRelated(catalogWithReviews, detail).map(card),
  };
}

export function pageData({ page, slug }, now = new Date()) {
  if (page === 'home') return homeData();
  if (page === 'shop') return shopData();
  if (page === 'product') return productData(slug, now);
  return null;
}

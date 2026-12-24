import { useEffect, useMemo, useState } from 'preact/hooks';
import { CollectionPicture } from '../components/Picture.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { later } from '../lib/later.js';
import { Link, useRouter } from '../lib/router.jsx';
import { useSearch } from '../lib/use-search.js';

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All pieces', testId: 'category-all' },
  { id: 'vases', label: 'Vases', testId: 'category-vases' },
  { id: 'tableware', label: 'Tableware', testId: 'category-tableware' },
  { id: 'planters', label: 'Planters', testId: 'category-planters' },
  { id: 'sculptural', label: 'Sculptural', testId: 'category-sculptural' },
];

const SORTS = {
  featured: (a, b) =>
    (b.featured ? 1 : 0) - (a.featured ? 1 : 0) ||
    (a.featuredRank ?? 999) - (b.featuredRank ?? 999) ||
    a.slug.localeCompare(b.slug),
  'price-asc': (a, b) => a.price - b.price || a.slug.localeCompare(b.slug),
  'price-desc': (a, b) => b.price - a.price || a.slug.localeCompare(b.slug),
  // Ties keep their search relevance order.
  rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
};

function categoryFromUrl(search) {
  const requested = new URLSearchParams(search).get('category');
  return CATEGORY_FILTERS.some((filter) => filter.id === requested) ? requested : null;
}

export default function Shop({ data }) {
  const { products } = data;
  const { location } = useRouter();
  const requestedCategory = categoryFromUrl(location.search);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(requestedCategory || 'all');
  const [sort, setSort] = useState('featured');
  const [search, warmUpSearch] = useSearch(query !== '');

  useEffect(() => {
    if (requestedCategory) setCategory(requestedCategory);
  }, [location]);

  const results = useMemo(() => (query && search ? search.searchCatalog(query) : null), [query, search]);

  const rows = useMemo(() => {
    if (!results) return products.slice().sort((a, b) => a.relevance - b.relevance);
    const bySlug = new Map(products.map((product) => [product.slug, product]));
    return results.slugs.map((slug) => bySlug.get(slug));
  }, [products, results]);

  const visible = useMemo(
    () =>
      rows
        .filter((product) => category === 'all' || product.category === category)
        .sort(SORTS[sort]),
    [rows, category, sort],
  );

  const activeLabel = CATEGORY_FILTERS.find((filter) => filter.id === category)?.label || 'All pieces';

  return (
    <div className="shop-page">
      <section className="collection-banner">
        <CollectionPicture
          className="collection-banner-image"
          src="/images/collection-header.png"
          sizes="max(100vw, 480px)"
          alt="Four stoneware vessels arranged on a studio plinth"
        />
        <div className="collection-banner-scrim" aria-hidden="true" />
        <div className="collection-banner-copy">
          <div className="container">
            <p className="eyebrow">The studio shelf</p>
            <h1>Stoneware for the table, the shelf, and the windowsill.</h1>
            <p className="collection-lede">
              Every piece is thrown, trimmed, and glazed by hand in the Mendocino studio. Small runs, quieter forms,
              and glazes mixed at the wheel.
            </p>
          </div>
        </div>
      </section>

      <div className="container shop-body">
        <div className="shop-toolbar">
          <div className="search-block">
            <label htmlFor="shop-search" className="search-label">
              Search the collection
            </label>
            <div className="search-field">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <input
                id="shop-search"
                data-testid="search-input"
                type="search"
                placeholder="Try “terracotta”, “bowl”, or “planter”"
                value={query}
                onFocus={warmUpSearch}
                onInput={(event) => setQuery(event.target.value)}
                autocomplete="off"
              />
              {query ? (
                <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <p className="search-suggestion" data-testid="search-suggestion">
              {results?.suggestion || '\u00a0'}
            </p>
          </div>

          <div className="sort-block">
            <label htmlFor="shop-sort">Sort by</label>
            <select
              id="shop-sort"
              data-testid="sort-select"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="rating">Top rated</option>
            </select>
          </div>
        </div>

        <div className="filter-row">
          <div className="filter-chips" role="group" aria-label="Filter by category">
            {CATEGORY_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                data-testid={filter.testId}
                className={category === filter.id ? 'chip active' : 'chip'}
                aria-pressed={category === filter.id}
                onClick={() => setCategory(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <p className="results-count" data-testid="results-count">
            {visible.length} {visible.length === 1 ? 'piece' : 'pieces'} · {activeLabel}
          </p>
        </div>

        <div className={later('product-grid shop-grid')} data-testid="product-grid">
          {visible.map((product) => (
            <ProductCard key={product.slug} product={product} loading="lazy" />
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="empty-state">
            <h2>Nothing quite matches yet</h2>
            <p>Try a broader word, or browse the full collection.</p>
            <button
              type="button"
              className="btn btn-clay"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
            >
              Reset filters
            </button>
          </div>
        ) : null}

        <p className="shop-footnote">
          Showing {visible.length} of {products.length} pieces from the current firing. {' '}
          <Link to="/product/terracotta-vessel">Meet the terracotta vessel</Link> — the piece that started the studio.
        </p>
      </div>
    </div>
  );
}

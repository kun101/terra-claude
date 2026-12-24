import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CollectionPicture } from '../components/Picture.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { searchCatalog, searchIndexFor } from '../lib/search.js';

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

export default function Shop() {
  const { catalog, config, status } = useStore();
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('featured');

  useEffect(() => {
    const fromUrl = params.get('category');
    if (fromUrl && CATEGORY_FILTERS.some((filter) => filter.id === fromUrl)) {
      setCategory(fromUrl);
    }
  }, [params]);

  // Controls respond immediately; the grid follows in a render that further input can interrupt.
  const shownQuery = useDeferredValue(query);
  const shownCategory = useDeferredValue(category);
  const shownSort = useDeferredValue(sort);

  const { rows, suggestion } = useMemo(() => {
    if (!catalog.length) return { rows: [], suggestion: '' };
    const bySlug = new Map(catalog.map((product) => [product.slug, product]));
    const result = searchCatalog(searchIndexFor(catalog), shownQuery);
    return { rows: result.slugs.map((slug) => bySlug.get(slug)), suggestion: result.suggestion };
  }, [catalog, shownQuery]);

  const visible = useMemo(
    () =>
      rows
        .filter((product) => shownCategory === 'all' || product.category === shownCategory)
        .sort(SORTS[shownSort]),
    [rows, shownCategory, shownSort],
  );

  const shownLabel = CATEGORY_FILTERS.find((filter) => filter.id === shownCategory)?.label || 'All pieces';

  return (
    <div className="shop-page">
      <section className="collection-banner">
        <CollectionPicture
          className="collection-banner-image"
          src={config?.collectionImage || '/images/collection-header.png'}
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
                onChange={(event) => setQuery(event.target.value)}
                autoComplete="off"
              />
              {query ? (
                <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <p className="search-suggestion" data-testid="search-suggestion">
              {suggestion || '\u00a0'}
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
            {visible.length} {visible.length === 1 ? 'piece' : 'pieces'} · {shownLabel}
          </p>
        </div>

        <div className="product-grid shop-grid" data-testid="product-grid">
          {visible.map((product) => (
            <ProductCard key={product.slug} product={product} loading="lazy" />
          ))}
        </div>

        {status === 'loading' && visible.length === 0 ? <p className="empty-state">Warming up the kiln…</p> : null}

        {visible.length === 0 && status === 'ready' ? (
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

        {catalog.length > 0 ? (
          <p className="shop-footnote">
            Showing {visible.length} of {catalog.length} pieces from the current firing. {' '}
            <Link to="/product/terracotta-vessel">Meet the terracotta vessel</Link> — the piece that started the
            studio.
          </p>
        ) : null}
      </div>
    </div>
  );
}

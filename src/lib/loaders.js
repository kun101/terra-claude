import { apiGet } from './api.js';
import { dataUrl } from './routes.js';

const PAGES = {
  home: () => import('../pages/Home.jsx'),
  shop: () => import('../pages/Shop.jsx'),
  product: () => import('../pages/Product.jsx'),
  cart: () => import('../pages/Cart.jsx'),
  notfound: () => import('../pages/NotFound.jsx'),
};

export function loadPage(name) {
  return PAGES[name]().then((module) => module.default);
}

const cache = new Map();

/** Fetches JSON once and remembers it; failures are forgotten so that they can be retried. */
export function fetchOnce(url) {
  if (!cache.has(url)) {
    const request = apiGet(url);
    cache.set(url, request);
    request.catch(() => cache.delete(url));
  }
  return cache.get(url);
}

export function loadData(route) {
  const url = dataUrl(route);
  if (!url) return Promise.resolve(null);
  // An unknown product is a page of its own, not a failed navigation.
  return fetchOnce(url).catch((error) => {
    if (route.page === 'product') return { error: error.status || 'network' };
    throw error;
  });
}

let search;

/** The search module with its index, fetched the first time somebody is about to type. */
export function loadSearch() {
  search ??= Promise.all([import('./search.js'), fetchOnce('/_data/search.json')]).then(
    ([{ prepareSearchIndex, rankPairings, searchCatalog }, payload]) => {
      const index = prepareSearchIndex(payload);
      return {
        searchCatalog: (query) => searchCatalog(index, query),
        rankPairings: (draft) => rankPairings(index, draft),
      };
    },
  );
  search.catch(() => {
    search = undefined;
  });
  return search;
}

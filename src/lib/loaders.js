import { apiGet } from './api.js';
import { dataUrl } from './routes.js';
import cartCss from '../pages/Cart.css?url';
import homeCss from '../pages/Home.css?url';
import notFoundCss from '../pages/NotFound.css?url';
import productCss from '../pages/Product.css?url';
import shopCss from '../pages/Shop.css?url';

const PAGES = {
  home: { css: homeCss, load: () => import('../pages/Home.jsx') },
  shop: { css: shopCss, load: () => import('../pages/Shop.jsx') },
  product: { css: productCss, load: () => import('../pages/Product.jsx') },
  cart: { css: cartCss, load: () => import('../pages/Cart.jsx') },
  notfound: { css: notFoundCss, load: () => import('../pages/NotFound.jsx') },
};

const styles = new Map();

/** The server puts the first page's styles into the HTML; those of later pages are linked when they are needed. */
export function stylesAreInline(name) {
  styles.set(name, Promise.resolve());
}

function loadStyles(name) {
  if (!styles.has(name)) {
    styles.set(
      name,
      new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = PAGES[name].css;
        link.onload = resolve;
        link.onerror = () => {
          styles.delete(name);
          link.remove();
          reject(new Error(`Could not load the styles of ${name}`));
        };
        document.head.append(link);
      }),
    );
  }
  return styles.get(name);
}

export function loadPage(name) {
  return Promise.all([PAGES[name].load(), loadStyles(name)]).then(([module]) => module.default);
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

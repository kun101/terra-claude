/** Maps a pathname to a page, for both the server and the client. */
export function matchRoute(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;
  if (path === '/') return { page: 'home' };
  if (/^\/shop$/i.test(path)) return { page: 'shop' };
  if (/^\/cart$/i.test(path)) return { page: 'cart' };
  const product = /^\/product\/([^/]+)$/i.exec(path);
  if (product) {
    try {
      return { page: 'product', slug: decodeURIComponent(product[1]) };
    } catch {
      return { page: 'product', slug: product[1] };
    }
  }
  return { page: 'notfound' };
}

/** URL of the JSON a page needs to render, or null when it needs none. */
export function dataUrl({ page, slug }) {
  if (page === 'home' || page === 'shop') return `/_data/${page}.json`;
  if (page === 'product') return `/_data/product/${encodeURIComponent(slug)}.json`;
  return null;
}

import { renderToString } from 'preact-render-to-string';
import App from './App.jsx';
import { matchRoute } from './lib/routes.js';
import Cart from './pages/Cart.jsx';
import Home from './pages/Home.jsx';
import NotFound from './pages/NotFound.jsx';
import Product from './pages/Product.jsx';
import Shop from './pages/Shop.jsx';

const PAGES = { home: Home, shop: Shop, product: Product, cart: Cart, notfound: NotFound };

export { matchRoute };

export function render({ pathname, search, data }) {
  const route = matchRoute(pathname);
  return renderToString(<App initial={{ location: { pathname, search }, route, Page: PAGES[route.page], data }} />);
}

import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.jsx';
import { loadData, loadPage } from './lib/loaders.js';
import { matchRoute } from './lib/routes.js';
import './fonts.css';
import './base.css';
import './styles.css';

const { pathname, search } = window.location;
const route = matchRoute(pathname);

const root = document.getElementById('root');
const app = (Page, data) => <App initial={{ location: { pathname, search }, route, Page, data }} />;

if (import.meta.env.DEV) {
  // The Vite dev server serves the bare template, so there is nothing to hydrate.
  Promise.all([loadPage(route.page), loadData(route)]).then(([Page, data]) => createRoot(root).render(app(Page, data)));
} else {
  loadPage(route.page).then((Page) => {
    hydrateRoot(root, app(Page, JSON.parse(document.getElementById('page-data').textContent)));
  });
}

import { hydrate, render } from 'preact';
import App from './App.jsx';
import { layOutLater } from './lib/later.js';
import { loadData, loadPage, stylesAreInline } from './lib/loaders.js';
import { matchRoute } from './lib/routes.js';
import './fonts.css';
import './base.css';
import './styles.css';
// Shared by the page chunks; importing them here keeps them out of small files of their own.
import './components/ProductCard.jsx';
import './lib/use-search.js';

const { pathname, search } = window.location;
const route = matchRoute(pathname);

const root = document.getElementById('root');
const app = (Page, data) => <App initial={{ location: { pathname, search }, route, Page, data }} />;

if (import.meta.env.DEV) {
  // The Vite dev server serves the bare template, so there is nothing to hydrate.
  Promise.all([loadPage(route.page), loadData(route)]).then(([Page, data]) => render(app(Page, data), root));
} else {
  stylesAreInline(route.page);
  loadPage(route.page).then(async (Page) => {
    // Analytics has to be in place before anything can navigate or fill the basket.
    await window.analyticsReady;
    const typed = [...root.querySelectorAll('input, select')]
      .filter((field) => field.value !== (field.defaultValue ?? field.options[0].value))
      .map((field) => [field, field.value]);

    hydrate(app(Page, JSON.parse(document.getElementById('page-data').textContent)), root);

    // Replay what the visitor did while the page was still static, letting each step render before the next.
    const rendered = () => new Promise((resolve) => setTimeout(resolve));
    removeEventListener('click', earlyClicks.listener, true);
    for (const [field, value] of typed) {
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }
    for (const button of earlyClicks) {
      await rendered();
      button.click();
    }
    // In a task of its own: this runs every load listener right away.
    await rendered();
    window.allowLoadEvent();
    await layOutLater();
  });
}

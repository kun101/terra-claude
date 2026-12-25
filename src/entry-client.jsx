import { hydrate, render } from 'preact';
import App from './App.jsx';
import { layOutLater } from './lib/later.js';
import { loadData, loadPage, stylesAreInline } from './lib/loaders.js';
import { hydrateInSteps, nextTask } from './lib/memo.js';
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
    // Not in the task that has just run all the modules.
    await nextTask();
    const data = JSON.parse(document.getElementById('page-data').textContent);

    // What the visitor has typed or chosen; the first render after hydration would reset it.
    const typed = new Map();
    const rememberInput = () => {
      for (const field of root.querySelectorAll('input, select')) {
        if (field.value !== (field.defaultValue ?? field.options[0].value)) typed.set(field, field.value);
      }
    };
    await hydrateInSteps(() => hydrate(app(Page, data), root), rememberInput);
    rememberInput();

    // Replay what the visitor did while the page was still static, letting each step render before the next.
    removeEventListener('click', earlyClicks.listener, true);
    for (const [field, value] of typed) {
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }
    for (const button of earlyClicks) {
      await nextTask();
      button.click();
    }
    // In a task of its own: this runs every load listener right away.
    await nextTask();
    window.allowLoadEvent();
    await layOutLater();
  });
}

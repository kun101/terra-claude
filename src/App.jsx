import PromoBanner from './components/PromoBanner.jsx';
import ScrollToTop from './components/ScrollToTop.jsx';
import SiteFooter from './components/SiteFooter.jsx';
import SiteHeader from './components/SiteHeader.jsx';
import { StoreProvider } from './context/StoreContext.jsx';
import { Router, useRouter } from './lib/router.jsx';

function CurrentPage() {
  const { route, Page, data } = useRouter();
  return <Page key={route.slug || route.page} data={data} />;
}

/** `initial` is `{ location, route, Page, data }`: the page to render first, on the server and when hydrating. */
export default function App({ initial }) {
  return (
    <Router initial={initial}>
      <StoreProvider>
        <ScrollToTop />
        <PromoBanner />
        <SiteHeader />
        <main id="main">
          <CurrentPage />
        </main>
        <SiteFooter />
      </StoreProvider>
    </Router>
  );
}

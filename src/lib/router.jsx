import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { loadData, loadPage } from './loaders.js';
import { matchRoute } from './routes.js';

const RouterContext = createContext(null);

const currentLocation = () => ({ pathname: window.location.pathname, search: window.location.search });

/**
 * Minimal client-side router. `initial` is the page the server rendered; later pages load their code and data in
 * parallel. Links prefetch both as soon as they are pointed at or focused, so most navigations are instant.
 */
export function Router({ initial, children }) {
  const [view, setView] = useState(initial);
  const latest = useRef(initial.location);

  const show = useCallback((location) => {
    latest.current = location;
    const route = matchRoute(location.pathname);
    const isLatest = () => latest.current === location;

    setView((current) => {
      const sameRoute = current.route.page === route.page && current.route.slug === route.slug;
      return sameRoute ? { ...current, location } : current;
    });

    const page = loadPage(route.page);
    const data = loadData(route);
    let settled = false;
    Promise.all([page, data]).then(
      ([Page, payload]) => {
        settled = true;
        if (isLatest()) setView({ location, route, Page, data: payload });
      },
      () => {
        settled = true;
        // The new page could not be fetched; a full navigation shows the browser's own error handling.
        if (isLatest()) window.location.assign(location.pathname + location.search);
      },
    );
    // Product pages show their loading state while a piece is being fetched.
    if (route.page === 'product') {
      page.then((Page) => {
        setTimeout(() => {
          if (!settled && isLatest()) setView({ location, route, Page, data: undefined });
        }, 60);
      }, () => {});
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const location = currentLocation();
      if (location.pathname === latest.current.pathname && location.search === latest.current.search) return;
      show(location);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [show]);

  const navigate = useCallback(
    (to) => {
      const url = new URL(to, window.location.href);
      const unchanged = url.href === window.location.href;
      window.history[unchanged ? 'replaceState' : 'pushState'](null, '', url.href);
      show({ pathname: url.pathname, search: url.search });
    },
    [show],
  );

  const value = useMemo(() => ({ ...view, navigate }), [view, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  return useContext(RouterContext);
}

function prefetch(event) {
  const url = new URL(event.currentTarget.href);
  const route = matchRoute(url.pathname);
  loadPage(route.page).catch(() => {});
  loadData(route).catch(() => {});
}

export function Link({ to, onClick, children, ...rest }) {
  const { navigate } = useRouter();
  const handleClick = (event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigate(to);
  };
  return (
    <a
      {...rest}
      href={to}
      onClick={handleClick}
      onPointerEnter={prefetch}
      onFocus={prefetch}
    >
      {children}
    </a>
  );
}

export function NavLink({ to, className = '', children }) {
  const { route } = useRouter();
  const active = matchRoute(to).page === route.page;
  return (
    <Link to={to} className={active ? `${className} active` : className} aria-current={active ? 'page' : undefined}>
      {children}
    </Link>
  );
}

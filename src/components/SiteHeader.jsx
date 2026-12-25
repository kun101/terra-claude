import logo from '../logo-128.avif?inline';
import { useCart } from '../context/StoreContext.jsx';
import { memo } from '../lib/memo.js';
import { Link, NavLink } from '../lib/router.jsx';

// The server puts the logo (0.7 KB) into the HTML. Hydration leaves the attribute alone; the client bundle only needs
// the URL.
const LOGO = import.meta.env.SSR ? logo : '/images/opt/logo-128.avif';

function CartLink() {
  const { cartCount } = useCart();
  return (
    <Link to="/cart" className="cart-link" data-testid="cart-link" aria-label={`Cart, ${cartCount} items`}>
      <i className="fa-solid fa-bag-shopping" aria-hidden="true" />
      <span>Basket</span>
      <span className="cart-count" data-testid="cart-count">
        {cartCount}
      </span>
    </Link>
  );
}

const SiteHeader = memo(function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="brand" aria-label="Terra and Kiln home">
          <span className="brand-mark" aria-hidden="true">
            <picture>
              <source type="image/avif" srcset={LOGO} />
              <img src="/images/logo.png" alt="" width="42" height="42" />
            </picture>
          </span>
          <span className="brand-type">
            <strong>Terra &amp; Kiln</strong>
            <small>stoneware studio</small>
          </span>
        </Link>

        <nav className="main-nav" aria-label="Primary">
          <NavLink to="/" className="nav-link">
            Home
          </NavLink>
          <NavLink to="/shop" className="nav-link">
            Shop
          </NavLink>
          <a className="nav-link" href="/#testimonials">
            Kind words
          </a>
          <a className="nav-link" href="/#newsletter">
            Studio notes
          </a>
        </nav>

        <div className="header-actions">
          <CartLink />
        </div>
      </div>
    </header>
  );
});

export default SiteHeader;

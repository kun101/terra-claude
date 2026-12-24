import { useStore } from '../context/StoreContext.jsx';

const PROMO_TEXT = 'Free studio shipping over $75 · Use code TERRA10 for 10% off your first order';

// Part of the server-rendered page. When it was dismissed on an earlier visit, the inline script in index.html hides
// it before first paint and the store removes it here after hydration.
export default function PromoBanner() {
  const { promoDismissed, dismissPromo } = useStore();

  if (promoDismissed) return null;

  return (
    <div className="promo-banner" data-testid="promo-banner">
      <span className="promo-text">{PROMO_TEXT}</span>
      <button type="button" className="promo-dismiss" data-testid="promo-dismiss" onClick={dismissPromo}>
        Dismiss
      </button>
    </div>
  );
}

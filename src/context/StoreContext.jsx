import { createContext } from 'preact';
import { useContext, useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';

export const CART_STORAGE_KEY = 'store-cart';
export const PROMO_STORAGE_KEY = 'store-promo-dismissed';

// One context per concern, so that a change only renders the components that show it.
const CartContext = createContext(null);
const PromoContext = createContext(null);
const HomeContext = createContext(null);
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function readStoredCart() {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function readPromoDismissed() {
  try {
    return window.localStorage.getItem(PROMO_STORAGE_KEY) === '1';
  } catch (storageError) {
    return false;
  }
}

// The server renders an empty basket and a visible promo; the visitor's own state follows right after hydration.

function CartProvider({ children }) {
  const [restored, setRestored] = useState(false);
  const [cart, setCart] = useState([]);

  useBrowserLayoutEffect(() => {
    setCart(readStoredCart());
    setRestored(true);
  }, []);

  useBrowserLayoutEffect(() => {
    if (!restored) return;
    document.documentElement.classList.remove('has-cart');
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (storageError) {
      /* storage may be unavailable in private mode */
    }
  }, [restored, cart]);

  const value = useMemo(
    () => ({
      cart,
      cartCount: cart.reduce((sum, item) => sum + item.quantity, 0),
      cartSubtotal: cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
      addToCart(item) {
        setCart((current) => {
          const existing = current.find((entry) => entry.id === item.id);
          if (existing) {
            return current.map((entry) =>
              entry.id === item.id ? { ...entry, quantity: entry.quantity + item.quantity } : entry,
            );
          }
          return [...current, item];
        });
      },
      updateQuantity(id, quantity) {
        setCart((current) => current.map((entry) => (entry.id === id ? { ...entry, quantity } : entry)));
      },
      removeItem(id) {
        setCart((current) => current.filter((entry) => entry.id !== id));
      },
      clearCart() {
        setCart([]);
      },
    }),
    [cart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

function PromoProvider({ children }) {
  const [promoDismissed, setPromoDismissed] = useState(false);

  useBrowserLayoutEffect(() => setPromoDismissed(readPromoDismissed()), []);

  const value = useMemo(
    () => ({
      promoDismissed,
      dismissPromo() {
        try {
          window.localStorage.setItem(PROMO_STORAGE_KEY, '1');
        } catch (storageError) {
          /* ignore */
        }
        setPromoDismissed(true);
      },
    }),
    [promoDismissed],
  );

  return <PromoContext.Provider value={value}>{children}</PromoContext.Provider>;
}

/** Where the visitor left the home page: the carousel position and the newsletter draft. */
function HomeProvider({ children }) {
  const carousel = useState(0);
  const draft = useState('');
  const value = useMemo(() => ({ carousel, draft }), [carousel[0], draft[0]]);
  return <HomeContext.Provider value={value}>{children}</HomeContext.Provider>;
}

export function StoreProvider({ children }) {
  return (
    <PromoProvider>
      <CartProvider>
        <HomeProvider>{children}</HomeProvider>
      </CartProvider>
    </PromoProvider>
  );
}

function useProvided(context) {
  const value = useContext(context);
  if (!value) throw new Error('The store can only be used inside StoreProvider');
  return value;
}

export const useCart = () => useProvided(CartContext);
export const usePromo = () => useProvided(PromoContext);
/** `[index, setIndex]` */
export const useCarousel = () => useProvided(HomeContext).carousel;
/** `[email, setEmail]` */
export const useNewsletterDraft = () => useProvided(HomeContext).draft;

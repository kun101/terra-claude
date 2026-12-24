import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';

export const CART_STORAGE_KEY = 'store-cart';
export const PROMO_STORAGE_KEY = 'store-promo-dismissed';

const StoreContext = createContext(null);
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

export function StoreProvider({ children }) {
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [emailDraft, setEmailDraft] = useState('');
  // The server renders an empty basket and a visible promo; the visitor's own state follows right after hydration.
  const [restored, setRestored] = useState(false);
  const [cart, setCart] = useState([]);
  const [promoDismissed, setPromoDismissed] = useState(false);

  useBrowserLayoutEffect(() => {
    setCart(readStoredCart());
    setPromoDismissed(readPromoDismissed());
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

  const addToCart = (item) => {
    setCart((current) => {
      const existing = current.find((entry) => entry.id === item.id);
      if (existing) {
        return current.map((entry) =>
          entry.id === item.id ? { ...entry, quantity: entry.quantity + item.quantity } : entry,
        );
      }
      return [...current, item];
    });
  };

  const updateQuantity = (id, quantity) => {
    const next = Math.max(1, Math.min(99, Number(quantity) || 1));
    setCart((current) => current.map((entry) => (entry.id === id ? { ...entry, quantity: next } : entry)));
  };

  const removeItem = (id) => {
    setCart((current) => current.filter((entry) => entry.id !== id));
  };

  const clearCart = () => setCart([]);

  const dismissPromo = () => {
    try {
      window.localStorage.setItem(PROMO_STORAGE_KEY, '1');
    } catch (storageError) {
      /* ignore */
    }
    setPromoDismissed(true);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const value = {
    carouselIndex,
    setCarouselIndex,
    emailDraft,
    setEmailDraft,
    cart,
    cartCount,
    cartSubtotal,
    addToCart,
    updateQuantity,
    removeItem,
    clearCart,
    promoDismissed,
    dismissPromo,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}

import { createContext, useContext, useEffect, useState } from 'react';
import { apiGet } from '../lib/api.js';

export const CART_STORAGE_KEY = 'store-cart';
export const PROMO_STORAGE_KEY = 'store-promo-dismissed';

const StoreContext = createContext(null);

function readStoredCart() {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

export function StoreProvider({ children }) {
  const [config, setConfig] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [emailDraft, setEmailDraft] = useState('');
  const [cart, setCart] = useState(readStoredCart);
  const [promoDismissed, setPromoDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(PROMO_STORAGE_KEY) === '1';
    } catch (storageError) {
      return false;
    }
  });

  useEffect(() => {
    let active = true;
    Promise.all([apiGet('/api/config'), apiGet('/api/products')])
      .then(([nextConfig, productsPayload]) => {
        if (!active) return;
        setConfig(nextConfig);
        setCatalog(productsPayload.products || []);
        setStatus('ready');
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError.message);
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (storageError) {
      /* storage may be unavailable in private mode */
    }
  }, [cart]);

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
    config,
    catalog,
    status,
    error,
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

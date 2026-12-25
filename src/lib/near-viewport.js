import { useEffect } from 'preact/hooks';
import { whenIdle } from './idle.js';

/**
 * Calls `callback` once, when the element is within `margin` of the viewport and the main thread has nothing more
 * urgent to do. `callback` may return a function that cleans up.
 */
export function useNearViewport(ref, margin, callback) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return callback();
    let removed = false;
    let cleanup;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        whenIdle(() => {
          if (!removed) cleanup = callback();
        });
      },
      { rootMargin: `${margin}px 0px` },
    );
    observer.observe(ref.current);
    return () => {
      removed = true;
      observer.disconnect();
      cleanup?.();
    };
  }, []);
}

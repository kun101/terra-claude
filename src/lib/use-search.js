import { useCallback, useEffect, useState } from 'preact/hooks';
import { loadSearch } from './loaders.js';

/** `[search, warmUp]`: `search` is null until `warmUp()` was called (or `needed` was true) and the index arrived. */
export function useSearch(needed) {
  const [search, setSearch] = useState(null);
  const warmUp = useCallback(() => {
    loadSearch().then(
      (loaded) => setSearch(loaded),
      () => {},
    );
  }, []);
  useEffect(() => {
    if (needed && !search) warmUp();
  }, [needed, search, warmUp]);
  return [search, warmUp];
}

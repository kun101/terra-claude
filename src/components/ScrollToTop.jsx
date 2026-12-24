import { useEffect } from 'react';
import { useRouter } from '../lib/router.jsx';

export default function ScrollToTop() {
  const { pathname } = useRouter().location;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

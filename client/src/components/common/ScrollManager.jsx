import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { scrollToTop, shouldResetScroll } from '@/utils/scroll';

/**
 * Scroll behaviour for the existing BrowserRouter. New pages start at the top,
 * while search, filter and pagination updates keep the reader in place.
 */
export default function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const previousPathnameRef = useRef(location.pathname);

  useEffect(() => {
    const reset = shouldResetScroll({
      navigationType,
      pathname: location.pathname,
      previousPathname: previousPathnameRef.current,
      hash: location.hash,
    });

    previousPathnameRef.current = location.pathname;

    if (reset) {
      scrollToTop();
    }
  }, [location.key, location.pathname, location.hash, navigationType]);

  return null;
}

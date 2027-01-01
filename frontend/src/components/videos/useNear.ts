import { useEffect, useState, type RefObject } from 'react';

/** Data saving is switched on, or the connection is so slow that nothing may be loaded in advance. Only Chrome and its relatives tell. */
function thriftyLine() {
  const line = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(line?.saveData || line?.effectiveType?.endsWith('2g'));
}

/**
 * Turns true, and stays so, when the visitor scrolls and the element is at most `margin` (a share of the screen) away
 * from the screen: the time to load what it will need. The edge of the videos may already show when the page opens,
 * and who never scrolls loads nothing (with `scrolled` false, being near is enough). Not before the page itself has
 * loaded, and never on a thrifty line.
 */
export function useNear(element: RefObject<Element>, margin: `${number}%`, scrolled = true) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!element.current || thriftyLine()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setNear(true);
      },
      { rootMargin: `${margin} 0%` },
    );
    const start = () => {
      if (document.readyState !== 'complete' || (scrolled && window.scrollY === 0)) return;
      stop();
      if (element.current) observer.observe(element.current);
    };
    const stop = () => {
      window.removeEventListener('load', start);
      window.removeEventListener('scroll', start);
    };
    window.addEventListener('load', start);
    window.addEventListener('scroll', start, { passive: true });
    start();
    return () => {
      stop();
      observer.disconnect();
    };
  }, [element, margin, scrolled]);
  return near;
}

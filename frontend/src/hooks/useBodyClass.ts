import { useLayoutEffect } from 'react';

/** Adds a class to <body> while the component is mounted (activates the page's scoped CSS). */
export function useBodyClass(className: string): void {
  // Before the first drawing; otherwise the page shows for a moment without its styles and then jumps.
  useLayoutEffect(() => {
    document.body.classList.add(className);
    return () => document.body.classList.remove(className);
  }, [className]);
}

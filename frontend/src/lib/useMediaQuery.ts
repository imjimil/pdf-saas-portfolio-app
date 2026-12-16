import { useSyncExternalStore } from 'react';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => matchMedia(query).matches,
  );
}

export const useIsWide = () => useMediaQuery('(min-width: 768px)');
export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

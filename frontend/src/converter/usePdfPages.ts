import { useEffect, useMemo, useState } from 'react';
import { usePdfThumbs } from './usePdfThumbs';

export interface PageImage {
  url: string;
  width: number;
  height: number;
}

/** A PDF's pages as shown, ready for `PagePlacer`: image URLs with their pixel sizes. Empty while loading. */
export function usePdfPages(file: File, password: string | undefined, maxPx: number) {
  const { thumbs, error } = usePdfThumbs(file, password, maxPx);
  const [sizes, setSizes] = useState<{ width: number; height: number }[]>([]);

  // The placer needs each page's shown size up front to keep its aspect ratio.
  useEffect(() => {
    let live = true;
    void Promise.all(thumbs.map((t) => createImageBitmap(new Blob([t.bytes])))).then((bitmaps) => {
      if (live) setSizes(bitmaps.map(({ width, height }) => ({ width, height })));
      bitmaps.forEach((b) => b.close());
    });
    return () => void (live = false);
  }, [thumbs]);

  const urls = useMemo(() => thumbs.map((t) => URL.createObjectURL(new Blob([t.bytes], { type: t.mime }))), [thumbs]);
  useEffect(() => () => urls.forEach(URL.revokeObjectURL), [urls]);

  const pages: PageImage[] = sizes.length === urls.length ? urls.map((url, i) => ({ url, ...sizes[i] })) : [];
  return { pages, error };
}

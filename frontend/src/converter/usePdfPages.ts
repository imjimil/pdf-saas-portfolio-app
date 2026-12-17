import { useCallback, useEffect, useRef, useState } from 'react';
import { runJob } from '../convert/runner';
import { toConvertError } from '../convert/errors';

export interface PageImage {
  /** The page's shown size (rotation applied). Only the ratio matters. */
  width: number;
  height: number;
  /** A rendered picture of the page, once it has been asked for and drawn. */
  url?: string;
}

interface State {
  sizes: { width: number; height: number }[];
  error?: { code: string; message: string };
}

/**
 * A PDF's pages for `PagePlacer`, loaded as they're looked at: every page's size comes up front (cheap, nothing
 * is drawn), and a page's picture is rendered when `show(n)` asks for it. Long PDFs stay quick and light on
 * phones, where rendering hundreds of pages at once would run out of memory.
 */
export function usePdfPages(file: File, password: string | undefined, maxPx: number) {
  const [state, setState] = useState<State>({ sizes: [] });
  const [urls, setUrls] = useState<Record<number, string>>({});
  const asked = useRef(new Set<number>());
  const queue = useRef<number[]>([]);
  const busy = useRef(false);
  const generation = useRef(0);
  const made = useRef<string[]>([]);

  useEffect(() => {
    const gen = ++generation.current;
    setState({ sizes: [] });
    setUrls({});
    asked.current = new Set();
    queue.current = [];
    file
      .arrayBuffer()
      .then((bytes) => runJob('pdf', { kind: 'action', action: 'page-sizes', from: 'pdf', files: [{ name: file.name, bytes }], options: { password } }, () => {}))
      .then(
        ([out]) => gen === generation.current && setState({ sizes: JSON.parse(new TextDecoder().decode(out.bytes)) }),
        (e) => gen === generation.current && setState({ sizes: [], error: toConvertError(e) }),
      );
    // Every picture goes when the file changes or the panel goes away; never while it may be on screen.
    return () => {
      made.current.forEach(URL.revokeObjectURL);
      made.current = [];
    };
  }, [file, password]);

  const src = useRef({ file, password, maxPx });
  src.current = { file, password, maxPx };

  /** Renders queued pages one at a time, newest request first, so flipping fast shows the page you stopped on. */
  const pump = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      while (queue.current.length) {
        const n = queue.current.pop()!;
        const gen = generation.current;
        const { file, password, maxPx } = src.current;
        try {
          const bytes = await file.arrayBuffer();
          const [img] = await runJob('pdf', { kind: 'action', action: 'thumbnails', from: 'pdf', files: [{ name: file.name, bytes }], options: { password, maxPx, pages: [n], quality: 0.85 } }, () => {});
          if (gen !== generation.current) continue; // a different file now: drop it
          const url = URL.createObjectURL(new Blob([img.bytes], { type: img.mime }));
          made.current.push(url);
          setUrls((u) => ({ ...u, [n]: url }));
        } catch {
          if (gen === generation.current) asked.current.delete(n); // let a later look try again
        }
      }
    } finally {
      busy.current = false;
    }
  }, []);

  /** Asks for page `n` (0-based) and, quietly after it, the next one. */
  const show = useCallback(
    (n: number) => {
      for (const p of [n + 1, n]) {
        if (p < 0 || p >= state.sizes.length || asked.current.has(p)) continue;
        asked.current.add(p);
        queue.current.push(p);
      }
      void pump();
    },
    [pump, state.sizes.length],
  );

  const pages: PageImage[] = state.sizes.map((s, i) => ({ ...s, url: urls[i] }));
  return { pages, error: state.error, show };
}

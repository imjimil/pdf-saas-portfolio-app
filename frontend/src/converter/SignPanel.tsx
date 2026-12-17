import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clampBox, type Box } from '../convert/placement';
import { Mark } from '../brand/Logo';
import type { PanelProps } from './panels';
import { PagePlacer } from './PagePlacer';
import { PdfPassword, isPasswordError } from './PageGrid';
import { SignaturePad } from './SignaturePad';
import { usePdfThumbs } from './usePdfThumbs';

/** The width a new signature box takes, as a fraction of the page. */
const SIGNATURE_WIDTH = 0.3;
const PAGE_PX = 1000;

interface Signature {
  png: Uint8Array;
  aspect: number;
}

/** Sign: make a signature, then place it on the pages. The result is the `placement` option. */
export function SignPanel({ files, options, setOption }: PanelProps) {
  const password = options.password as string | undefined;
  const { thumbs, error } = usePdfThumbs(files[0], password, PAGE_PX);
  const [sizes, setSizes] = useState<{ width: number; height: number }[]>([]);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);

  // The placer needs each page's shown size up front to keep its aspect ratio.
  useEffect(() => {
    let live = true;
    void Promise.all(thumbs.map((t) => createImageBitmap(new Blob([t.bytes])))).then((bitmaps) => {
      if (!live) return;
      setSizes(bitmaps.map(({ width, height }) => ({ width, height })));
      bitmaps.forEach((b) => b.close());
    });
    return () => void (live = false);
  }, [thumbs]);

  const pageUrls = useMemo(() => thumbs.map((t) => URL.createObjectURL(new Blob([t.bytes], { type: t.mime }))), [thumbs]);
  useEffect(() => () => pageUrls.forEach(URL.revokeObjectURL), [pageUrls]);
  const pages = sizes.length === thumbs.length ? pageUrls.map((url, i) => ({ url, ...sizes[i] })) : [];

  const signatureUrl = useMemo(() => signature && URL.createObjectURL(new Blob([signature.png.slice()], { type: 'image/png' })), [signature]);
  useEffect(() => () => void (signatureUrl && URL.revokeObjectURL(signatureUrl)), [signatureUrl]);

  /** Height of a box this wide on page `i` that fits the signature's shape. */
  const heightFor = useCallback(
    (page: number, w: number) => (signature ? (w * pages[page].width) / signature.aspect / pages[page].height : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature, pages.length],
  );

  // A new signature may be a different shape: keep each box's width and refit its height.
  useEffect(() => {
    if (signature && pages.length) setBoxes((bs) => bs.map((b) => clampBox({ ...b, h: heightFor(b.page, b.w) })));
  }, [signature?.aspect, heightFor, pages.length]);

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('placement', signature && boxes.length ? { png: signature.png, boxes } : undefined), [signature, boxes]);

  const onSignature = useCallback((png: Uint8Array | null, aspect: number) => setSignature(png && { png, aspect }), []);

  const status = !signature ? 'Make your signature first.' : !boxes.length ? 'Tap the page where your signature goes.' : '';

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">This adds a picture of your signature. It isn't a certificate-based digital signature.</p>
      <SignaturePad onChange={onSignature} />
      {isPasswordError(error) ? (
        <PdfPassword error={error!} initial={password} onSubmit={(v) => setOption('password', v)} />
      ) : error ? (
        <p className="text-ember">{error.message}</p>
      ) : !pages.length ? (
        <p className="flex items-center gap-2 text-ink-soft">
          <Mark size={22} spinning /> Loading pages…
        </p>
      ) : (
        <PagePlacer
          pages={pages}
          boxes={boxes}
          onChange={setBoxes}
          noun="signature"
          newBox={(page, cx, cy) => {
            const h = heightFor(page, SIGNATURE_WIDTH);
            return { page, x: cx - SIGNATURE_WIDTH / 2, y: cy - h / 2, w: SIGNATURE_WIDTH, h };
          }}
          render={() => signatureUrl && <img src={signatureUrl} alt="" className="size-full object-contain" />}
        />
      )}
      <p aria-live="polite" className="min-h-6 font-semibold text-mulberry-600">{status}</p>
    </div>
  );
}

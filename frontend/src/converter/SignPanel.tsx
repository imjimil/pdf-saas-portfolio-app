import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clampBox, type Box } from '../convert/placement';
import { Mark } from '../brand/Logo';
import type { PanelProps } from './panels';
import { PagePlacer } from './PagePlacer';
import { PdfPassword, isPasswordError } from './PageGrid';
import { SignaturePad } from './SignaturePad';
import { usePdfPages } from './usePdfPages';

/** The width a new signature box takes, as a fraction of the page. */
const SIGNATURE_WIDTH = 0.3;
const PAGE_PX = 1400;

interface Signature {
  png: Uint8Array;
  aspect: number;
}

/** Sign: make a signature, then place it on the pages. The result is the `placement` option. */
export function SignPanel({ files, options, setOption }: PanelProps) {
  const password = options.password as string | undefined;
  const { pages, error, show } = usePdfPages(files[0], password, PAGE_PX);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);

  const signatureUrl = useMemo(() => signature && URL.createObjectURL(new Blob([signature.png.slice()], { type: 'image/png' })), [signature]);
  useEffect(() => () => void (signatureUrl && URL.revokeObjectURL(signatureUrl)), [signatureUrl]);

  const sizes = useRef(pages);
  sizes.current = pages;
  /** The signature's shape on page `n`, in page fractions, so a box never stretches it. */
  const aspectOn = useCallback(
    (n: number) => {
      const p = sizes.current[n];
      return signature && p ? (signature.aspect * p.height) / p.width : undefined;
    },
    [signature],
  );

  // A new signature may be a different shape: keep each box's width and centre and refit its height.
  useEffect(() => {
    if (!signature) return;
    setBoxes((bs) =>
      bs.map((b) => {
        const a = aspectOn(b.page);
        if (!a) return b;
        const h = b.w / a;
        return clampBox({ ...b, y: b.y + b.h / 2 - h / 2, h }, 0.02, a);
      }),
    );
  }, [signature?.aspect, aspectOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('placement', signature && boxes.length ? { png: signature.png, boxes } : undefined), [signature, boxes]);

  const onSignature = useCallback((png: Uint8Array | null, aspect: number) => setSignature(png && { png, aspect }), []);

  const status = !signature ? 'Make your signature first.' : !boxes.length ? 'Tap the page where your signature goes.' : '';

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="sign-make" className="flex flex-col gap-3">
        <h3 id="sign-make" className="text-lg">1. Your signature</h3>
        <p className="text-sm text-ink-soft">This adds a picture of your signature. It isn't a certificate-based digital signature.</p>
        <SignaturePad onChange={onSignature} />
      </section>
      <section aria-labelledby="sign-place" className="flex flex-col gap-3">
        <h3 id="sign-place" className="text-lg">2. Place it</h3>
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
            onShow={show}
            boxes={boxes}
            onChange={setBoxes}
            noun="signature"
            aspect={aspectOn}
            draw
            newBox={(page, cx, cy) => {
              const a = aspectOn(page) ?? 3;
              const h = SIGNATURE_WIDTH / a;
              return { page, x: cx - SIGNATURE_WIDTH / 2, y: cy - h / 2, w: SIGNATURE_WIDTH, h };
            }}
            render={() => signatureUrl && <img src={signatureUrl} alt="" className="pointer-events-none size-full object-contain" />}
          />
        )}
        <p aria-live="polite" className="min-h-6 font-semibold text-mulberry-600">{status}</p>
      </section>
    </div>
  );
}

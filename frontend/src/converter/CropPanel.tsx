import { useEffect, useRef, useState } from 'react';
import { clampBox, type Box } from '../convert/placement';
import { Chip } from '../ui/Chip';
import type { PanelProps } from './panels';
import { PagePlacer } from './PagePlacer';

/** What a fresh crop keeps: the middle of the image. */
const START: Box = { page: 0, x: 0.1, y: 0.1, w: 0.8, h: 0.8 };

/** Crop shapes: free, the photo's own, or width:height in pixels. */
const SHAPES: [id: string, label: string, ratio?: number][] = [
  ['free', 'Free'],
  ['original', 'Original'],
  ['1:1', 'Square', 1],
  ['4:5', '4:5', 4 / 5],
  ['4:3', '4:3', 4 / 3],
  ['3:2', '3:2', 3 / 2],
  ['16:9', '16:9', 16 / 9],
  ['9:16', '9:16', 9 / 16],
];

/** Crop: one box over the image as the browser shows it (EXIF rotation applied, as the engine does too). */
export function CropPanel({ files, options, setOption }: PanelProps) {
  const file = files[0];
  const [url, setUrl] = useState<string>();
  // Made and revoked in one effect, so StrictMode's dev remount doesn't leave a revoked URL behind.
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [boxes, setBoxes] = useState<Box[]>(() => (options.box ? [options.box as Box] : [START]));
  const [shape, setShape] = useState(() => String(options.cropShape ?? 'free'));

  useEffect(() => {
    if (!url) return;
    let live = true;
    const img = new Image();
    img.src = url;
    img.decode().then(() => live && setSize({ width: img.naturalWidth, height: img.naturalHeight }), () => {});
    return () => void (live = false);
  }, [url]);

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('box', boxes[0]), [boxes]);
  useEffect(() => report.current('cropShape', shape), [shape]);

  /** A pixel ratio as the box's shape in page fractions; `original` is the image's own, which is 1. */
  const aspectOf = (id: string) => {
    if (!size || id === 'free') return undefined;
    if (id === 'original') return 1;
    const ratio = SHAPES.find(([s]) => s === id)?.[2];
    return ratio && (ratio * size.height) / size.width;
  };
  const aspect = aspectOf(shape);

  const pick = (id: string) => {
    setShape(id);
    const a = aspectOf(id);
    if (!a) return;
    // Keep the crop where it is: same centre, as much of its size as the new shape allows.
    setBoxes(([b = START]) => {
      const fitted = clampBox({ ...b, h: Math.sqrt((b.w * b.h) / a), w: Math.sqrt(b.w * b.h * a) }, 0.02, a);
      return [clampBox({ ...fitted, x: b.x + b.w / 2 - fitted.w / 2, y: b.y + b.h / 2 - fitted.h / 2 }, 0.02, a)];
    });
  };

  if (!size) return <p className="text-ink-soft">Loading image…</p>;
  const b = boxes[0];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="mb-2 text-lg">Shape</h3>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Crop shape">
          {SHAPES.map(([id, label]) => (
            <Chip key={id} selected={shape === id} onClick={() => pick(id)} className="px-3.5">
              {label}
            </Chip>
          ))}
        </div>
      </div>
      <PagePlacer
        pages={[{ url, ...size }]}
        boxes={boxes}
        onChange={setBoxes}
        noun="crop"
        single
        draw
        shade
        aspect={() => aspect}
        newBox={(page, cx, cy) => {
          const { w, h } = boxes[0] ?? START;
          return { page, x: cx - w / 2, y: cy - h / 2, w, h };
        }}
      />
      {b && (
        <p className="text-sm text-ink-soft" aria-live="polite">
          Keeps {Math.round(b.w * size.width)} × {Math.round(b.h * size.height)} px of {size.width} × {size.height}.
        </p>
      )}
    </div>
  );
}

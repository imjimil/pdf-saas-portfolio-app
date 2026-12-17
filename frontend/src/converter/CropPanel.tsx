import { useEffect, useMemo, useRef, useState } from 'react';
import type { Box } from '../convert/placement';
import type { PanelProps } from './panels';
import { PagePlacer } from './PagePlacer';

/** What a fresh crop keeps: the middle of the image. */
const START: Box = { page: 0, x: 0.1, y: 0.1, w: 0.8, h: 0.8 };

/** Crop: one box over the image as the browser shows it (EXIF rotation applied, as the engine does too). */
export function CropPanel({ files, setOption }: PanelProps) {
  const file = files[0];
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [boxes, setBoxes] = useState<Box[]>([START]);

  useEffect(() => {
    let live = true;
    const img = new Image();
    img.src = url;
    img.decode().then(() => live && setSize({ width: img.naturalWidth, height: img.naturalHeight }), () => {});
    return () => void (live = false);
  }, [url]);

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('box', boxes[0]), [boxes]);

  if (!size) return <p className="text-ink-soft">Loading image…</p>;
  return (
    <PagePlacer
      pages={[{ url, ...size }]}
      boxes={boxes}
      onChange={setBoxes}
      noun="crop"
      single
      newBox={(page, cx, cy) => {
        const { w, h } = boxes[0] ?? START;
        return { page, x: cx - w / 2, y: cy - h / 2, w, h };
      }}
    />
  );
}

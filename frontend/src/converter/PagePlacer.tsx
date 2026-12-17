import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, Trash2, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { clampBox, type Box } from '../convert/placement';
import { Button } from '../ui/Button';
import { cn } from '../lib/cn';

const STEP = 0.01;
const BIG_STEP = 0.05;
const GROW = 1.1;
const SHRINK = 0.9;

interface Props {
  /** Shown size in px of each page image. */
  pages: { url: string; width: number; height: number }[];
  boxes: Box[];
  onChange: (boxes: Box[]) => void;
  /** Used in every label: 'signature', 'crop', 'redaction'. */
  noun: string;
  /** The box to add, centred on a point given as fractions of the page. */
  newBox: (page: number, cx: number, cy: number) => Box;
  /** At most one box: tapping the page moves it instead of adding another. */
  single?: boolean;
  /** What to draw inside a box (a signature image, a black fill). */
  render?: (box: Box, index: number) => ReactNode;
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Places boxes on pages by tapping, with buttons or arrow keys, or by dragging. Nothing needs a drag. */
export function PagePlacer({ pages, boxes, onChange, noun, newBox, single, render }: Props) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number>();
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{ index: number; startX: number; startY: number; from: Box } | null>(null);

  const current = pages[page];
  const patch = (i: number, fn: (b: Box) => Box) => onChange(boxes.map((b, j) => (j === i ? clampBox(fn(b)) : b)));
  const add = (cx: number, cy: number) => {
    const box = clampBox(newBox(page, cx, cy));
    if (single && boxes.length) {
      onChange([{ ...box }]);
      setSelected(0);
    } else {
      onChange([...boxes, box]);
      setSelected(boxes.length);
    }
  };
  const nudge = (i: number, dx: number, dy: number) => patch(i, (b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
  const resize = (i: number, factor: number) =>
    patch(i, (b) => {
      const w = b.w * factor;
      const h = b.h * factor;
      return { ...b, x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h };
    });
  const remove = (i: number) => {
    onChange(boxes.filter((_, j) => j !== i));
    setSelected(undefined);
  };

  const tap = (e: React.MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    add((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };

  const onKey = (i: number) => (e: KeyboardEvent) => {
    const d = e.shiftKey ? BIG_STEP : STEP;
    const move: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (!move[e.key]) return;
    e.preventDefault();
    nudge(i, ...move[e.key]);
  };

  const startDrag = (i: number) => (e: PointerEvent<HTMLDivElement>) => {
    setSelected(i);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { index: i, startX: e.clientX, startY: e.clientY, from: boxes[i] };
  };
  const moveDrag = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const r = img.current?.getBoundingClientRect();
    if (!d || !r) return;
    patch(d.index, () => ({ ...d.from, x: d.from.x + (e.clientX - d.startX) / r.width, y: d.from.y + (e.clientY - d.startY) / r.height }));
  };

  const step = (shift: boolean) => (shift ? BIG_STEP : STEP);
  /** A toolbar button: "Move signature 1 left" is `tool(i, 'Move', 'left', …)`. */
  const tool = (i: number, verb: string, tail: string, Icon: LucideIcon, run: (shift: boolean) => void) => (
    <Button key={tail || verb} variant="secondary" aria-label={`${verb} ${noun} ${i + 1}${tail && ` ${tail}`}`} onClick={(e) => run(e.shiftKey)} className="px-3">
      <Icon className="size-4" aria-hidden />
    </Button>
  );

  return (
    <div className="flex flex-col gap-3">
      {pages.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button variant="secondary" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          <span aria-live="polite" className="font-semibold">Page {page + 1} of {pages.length}</span>
          <Button variant="secondary" aria-label="Next page" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}>
            <ChevronRight className="size-5" aria-hidden />
          </Button>
        </div>
      )}

      <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-chip border border-thread bg-silk shadow-sm">
        <img
          ref={img}
          src={current.url}
          alt={`Page ${page + 1}`}
          draggable={false}
          onClick={tap}
          className="block h-auto max-w-full cursor-crosshair"
          style={{ aspectRatio: `${current.width} / ${current.height}` }}
        />
        {boxes.map((b, i) =>
          b.page !== page ? null : (
            <div
              key={i}
              role="group"
              tabIndex={0}
              aria-label={`${capital(noun)} ${i + 1} on page ${b.page + 1}`}
              onFocus={() => setSelected(i)}
              onKeyDown={onKey(i)}
              onPointerDown={startDrag(i)}
              onPointerMove={moveDrag}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              className={cn('absolute cursor-move touch-none', selected === i && 'ring-2 ring-mulberry-600/40')}
              style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, border: '2px solid var(--color-mulberry-600)' }}
            >
              {render?.(b, i)}
            </div>
          ),
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(!single || !boxes.length) && (
          <Button variant="secondary" onClick={() => add(0.5, 0.5)}>
            Add {noun} here
          </Button>
        )}
      </div>

      {selected !== undefined && boxes[selected] && (
        <div role="toolbar" aria-label={`${capital(noun)} ${selected + 1}`} className="flex flex-wrap gap-2">
          {tool(selected, 'Move', 'left', ArrowLeft, (s) => nudge(selected, -step(s), 0))}
          {tool(selected, 'Move', 'right', ArrowRight, (s) => nudge(selected, step(s), 0))}
          {tool(selected, 'Move', 'up', ArrowUp, (s) => nudge(selected, 0, -step(s)))}
          {tool(selected, 'Move', 'down', ArrowDown, (s) => nudge(selected, 0, step(s)))}
          {tool(selected, 'Make', 'bigger', ZoomIn, () => resize(selected, GROW))}
          {tool(selected, 'Make', 'smaller', ZoomOut, () => resize(selected, SHRINK))}
          {tool(selected, 'Remove', '', Trash2, () => remove(selected))}
        </div>
      )}
    </div>
  );
}

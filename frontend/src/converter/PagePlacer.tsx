import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsLeftRight, ChevronsRightLeft, ChevronsUpDown,
  Maximize2, Minimize2, Trash2, Undo2, ZoomIn, ZoomOut, type LucideIcon,
} from 'lucide-react';
import { clampBox, type Box } from '../convert/placement';
import { Mark } from '../brand/Logo';
import { Button } from '../ui/Button';
import { cn } from '../lib/cn';
import { useMediaQuery } from '../lib/useMediaQuery';

const STEP = 0.01;
const BIG_STEP = 0.05;
const GROW = 1.1;
const SHRINK = 1 / GROW;
/** Pointer travel (px) before a press on the page counts as drawing a box, not a click. */
const DRAW_SLOP = 6;

export interface PlacerPage {
  /** The page's shown size; only the ratio matters. */
  width: number;
  height: number;
  /** Its picture, once rendered. A placeholder of the right shape shows until then. */
  url?: string;
}

interface Props {
  pages: PlacerPage[];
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
  /** Locks a box's shape on page n: width ÷ height as page fractions. Unlocked boxes get separate width and height controls. */
  aspect?: (page: number) => number | undefined;
  /** Mouse users can drag across the page to draw a box. Touch keeps the page scrollable and uses taps. */
  draw?: boolean;
  /** Called with the page on screen, so the caller can render it (and the next one). */
  onShow?: (page: number) => void;
  /** Dims everything outside the boxes, as a crop does. */
  shade?: boolean;
  /** Controlled current page; the placer keeps its own when left out. */
  page?: number;
  onPage?: (page: number) => void;
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** Places boxes on pages by tapping, with buttons or the keyboard, or by dragging. Nothing needs a drag. */
export function PagePlacer({ pages, boxes, onChange, noun, newBox, single, render, aspect, draw, shade, onShow, page: pageProp, onPage }: Props) {
  const [ownPage, setOwnPage] = useState(0);
  const page = Math.min(pageProp ?? ownPage, Math.max(0, pages.length - 1));
  const setPage = (n: number) => (onPage ?? setOwnPage)(n);
  const [picked, setPicked] = useState<number>();
  const [big, setBig] = useState(false);
  const [undo, setUndo] = useState<{ boxes: Box[]; said: string } | null>(null);
  const [preview, setPreview] = useState<Box | null>(null);
  const coarse = useMediaQuery('(pointer: coarse)');
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ index: number; mode: 'move' | 'size'; startX: number; startY: number; from: Box } | null>(null);
  const drawing = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const hintId = useId();

  // A single box is always the one being edited, so its controls are on screen from the start.
  const selected = single ? (boxes.length ? 0 : undefined) : picked !== undefined && boxes[picked] ? picked : undefined;
  const current = pages[page];

  useEffect(() => void (pages.length && onShow?.(page)), [page, pages.length, onShow]);
  // Moving to another page puts the toolbar away unless its box is there.
  useEffect(() => setPicked((p) => (p !== undefined && boxes[p]?.page === page ? p : undefined)), [page]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return null;

  const lock = (b: Box) => aspect?.(b.page);
  const fit = (b: Box) => clampBox(b, 0.02, lock(b));
  /** Every change goes through here; only removals can be undone, and any other change ends the chance. */
  const commit = (next: Box[], removed?: string) => {
    setUndo(removed ? { boxes, said: removed } : null);
    onChange(next);
  };
  const patch = (i: number, fn: (b: Box) => Box) => commit(boxes.map((b, j) => (j === i ? fit(fn(b)) : b)));

  const add = (b: Box) => {
    const box = fit(b);
    if (single && boxes.length) commit([box]);
    else {
      commit([...boxes, box]);
      setPicked(boxes.length);
    }
  };
  const nudge = (i: number, dx: number, dy: number) => patch(i, (b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
  /** Scales around the centre: `fw` the width, `fh` the height. A locked shape only ever scales evenly. */
  const scale = (i: number, fw: number, fh: number) =>
    patch(i, (b) => {
      const shape = lock(b);
      const w = b.w * (shape && fw === 1 ? fh : fw);
      const h = shape ? w / shape : b.h * fh;
      return { ...b, x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h };
    });
  const remove = (i: number) => {
    commit(boxes.filter((_, j) => j !== i), `Removed ${noun} ${i + 1}.`);
    setPicked(undefined);
  };
  const removeAll = () => {
    commit([], `Removed ${count(boxes.length, noun)}.`);
    setPicked(undefined);
  };

  /** A pointer position as fractions of the page. */
  const at = (e: { clientX: number; clientY: number }) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r };
  };

  const tap = (e: React.MouseEvent) => {
    if (swallowClick.current) return void (swallowClick.current = false);
    const p = at(e);
    add(newBox(page, p.x, p.y));
  };

  // Drawing a box: mouse only, from a press on the page itself (not on a box).
  const pageDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!draw || e.pointerType !== 'mouse' || e.button !== 0) return; // presses on a box never get here: it stops them
    const p = at(e);
    drawing.current = { x: p.x, y: p.y, px: e.clientX, py: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const drawnBox = (e: PointerEvent): Box => {
    const d = drawing.current!;
    const p = at(e);
    const [x0, x1] = [Math.max(0, Math.min(d.x, p.x)), Math.min(1, Math.max(d.x, p.x))];
    const [y0, y1] = [Math.max(0, Math.min(d.y, p.y)), Math.min(1, Math.max(d.y, p.y))];
    const shape = aspect?.(page);
    // A locked shape follows the drag's width.
    return { page, x: x0, y: y0, w: x1 - x0, h: shape ? (x1 - x0) / shape : y1 - y0 };
  };
  const pageMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drawing.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.px, e.clientY - d.py) < DRAW_SLOP) return;
    d.moved = true;
    setPreview(drawnBox(e));
  };
  const pageUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drawing.current;
    drawing.current = null;
    if (!d?.moved) return;
    swallowClick.current = true;
    setPreview(null);
    add(drawnBox(e));
  };

  const startDrag = (i: number, mode: 'move' | 'size') => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    setPicked(i);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { index: i, mode, startX: e.clientX, startY: e.clientY, from: boxes[i] };
  };
  const moveDrag = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const { r } = at(e);
    const dx = (e.clientX - d.startX) / r.width;
    const dy = (e.clientY - d.startY) / r.height;
    const { from } = d;
    if (d.mode === 'move') return patch(d.index, () => ({ ...from, x: from.x + dx, y: from.y + dy }));
    // Resizing from the bottom-right corner: the top-left stays put and the box stops at the page edge.
    const shape = lock(from);
    let w = Math.min(from.w + dx, 1 - from.x);
    let h = Math.min(from.h + dy, 1 - from.y);
    if (shape) {
      w = Math.min(w, (1 - from.y) * shape);
      h = w / shape;
    }
    patch(d.index, () => ({ ...from, w, h }));
  };
  const endDrag = () => (drag.current = null);

  const onKey = (i: number) => (e: KeyboardEvent) => {
    const d = e.shiftKey ? BIG_STEP : STEP;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (arrows[e.key] && e.altKey && !lock(boxes[i])) {
      const size: Record<string, [number, number]> = { ArrowLeft: [SHRINK, 1], ArrowRight: [GROW, 1], ArrowUp: [1, SHRINK], ArrowDown: [1, GROW] };
      scale(i, ...size[e.key]);
    } else if (arrows[e.key]) nudge(i, ...arrows[e.key]);
    else if (e.key === '+' || e.key === '=') scale(i, GROW, GROW);
    else if (e.key === '-' || e.key === '_') scale(i, SHRINK, SHRINK);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !single) remove(i);
    else return;
    e.preventDefault();
  };

  const step = (shift: boolean) => (shift ? BIG_STEP : STEP);
  /** A toolbar button: "Move signature 1 left" is `tool(i, 'Move', 'left', …)`. */
  const tool = (i: number, verb: string, tail: string, Icon: LucideIcon, run: (shift: boolean) => void) => {
    const label = `${verb} ${noun} ${i + 1}${tail && ` ${tail}`}`;
    return (
      <Button key={verb + tail} variant="secondary" aria-label={label} title={label} onClick={(e) => run(e.shiftKey)} className="px-0">
        <Icon className="size-5" aria-hidden />
      </Button>
    );
  };

  const onThisPage = boxes.filter((b) => b.page === page).length;
  const marked = (n: number) => boxes.filter((b) => b.page === n).length;
  const hint = single
    ? `${coarse ? 'Tap' : 'Click'} the picture to move the ${noun} there${draw && !coarse ? ', or drag across it to draw a new one' : ''}. Drag the corner dot to resize.`
    : `${coarse ? 'Tap' : 'Click'} the page to add a ${noun}${draw && !coarse ? ', or drag across it to draw one' : ''}. ${coarse ? 'Tap' : 'Select'} a ${noun} to move or resize it.`;
  const ratio = current.width / current.height;
  // Fitted: the whole page shows at once. Bigger: as wide as the column, for fine work on small text.
  const width = big ? '100%' : `min(100%, calc(min(72svh, 56rem) * ${ratio}))`;

  return (
    <div className="flex flex-col gap-3">
      <p id={hintId} className="text-sm text-ink-soft">
        {hint}
        <span className="sr-only"> With the keyboard: arrow keys move it{aspect?.(page) ? '' : ', Alt with arrow keys changes its width and height'}, plus and minus change its size{single ? '' : ', Delete removes it'}.</span>
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {pages.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)} className="px-0">
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
            <label className="sr-only" htmlFor={hintId + 'page'}>Page</label>
            <select
              id={hintId + 'page'}
              value={page}
              onChange={(e) => setPage(Number(e.target.value))}
              className="h-11 max-w-[60vw] min-w-0 rounded-full border border-thread bg-surface px-3 font-semibold text-mulberry"
            >
              {pages.map((_, n) => (
                <option key={n} value={n}>
                  Page {n + 1} of {pages.length}{marked(n) ? ` · ${count(marked(n), noun)}` : ''}
                </option>
              ))}
            </select>
            <Button variant="secondary" aria-label="Next page" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)} className="px-0">
              <ChevronRight className="size-5" aria-hidden />
            </Button>
          </div>
        ) : (
          <span />
        )}
        <Button variant="ghost" onClick={() => setBig(!big)} aria-pressed={big} className="px-3">
          {big ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
          {big ? 'Fit page' : 'Bigger page'}
        </Button>
      </div>

      <div
        ref={stage}
        onClick={tap}
        onPointerDown={pageDown}
        onPointerMove={pageMove}
        onPointerUp={pageUp}
        onPointerCancel={() => ((drawing.current = null), setPreview(null))}
        className={cn('relative mx-auto max-w-full touch-manipulation select-none rounded-chip border border-thread bg-white shadow-sm', draw && !coarse ? 'cursor-crosshair' : 'cursor-pointer')}
        style={{ width, aspectRatio: `${current.width} / ${current.height}` }}
      >
        {current.url ? (
          <img src={current.url} alt={`Page ${page + 1}`} draggable={false} className="block size-full rounded-chip" />
        ) : (
          <div role="img" aria-label={`Page ${page + 1}, loading`} className="grid size-full place-items-center">
            <Mark size={28} spinning />
          </div>
        )}
        {shade && (
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-chip">
            {boxes.filter((b) => b.page === page).map((b, i) => (
              <div key={i} className="absolute" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, boxShadow: '0 0 0 200vmax rgb(20 12 24 / 0.5)' }} />
            ))}
          </div>
        )}
        {boxes.map((b, i) =>
          b.page !== page ? null : (
            <div
              key={i}
              role="group"
              tabIndex={0}
              aria-label={`${capital(noun)} ${i + 1} on page ${b.page + 1}`}
              aria-describedby={hintId}
              onFocus={() => setPicked(i)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={onKey(i)}
              onPointerDown={startDrag(i, 'move')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className={cn(
                'absolute cursor-move touch-none outline-offset-2',
                selected === i ? 'ring-4 ring-mulberry-600/30' : '',
              )}
              style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, border: '2px solid var(--color-mulberry-600)' }}
            >
              {render?.(b, i)}
              {selected === i && (
                // A generous, invisible grab area around a small dot, so a finger can find it.
                <div
                  aria-hidden
                  onPointerDown={startDrag(i, 'size')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="absolute -right-5 -bottom-5 grid size-10 cursor-nwse-resize touch-none place-items-center"
                >
                  <span className="size-4 rounded-full border-2 border-white bg-mulberry-600 shadow" />
                </div>
              )}
            </div>
          ),
        )}
        {preview && (
          <div
            aria-hidden
            className="pointer-events-none absolute border-2 border-dashed border-mulberry-600 bg-mulberry-600/10"
            style={{ left: `${preview.x * 100}%`, top: `${preview.y * 100}%`, width: `${preview.w * 100}%`, height: `${preview.h * 100}%` }}
          />
        )}
      </div>

      {selected !== undefined && boxes[selected] && (
        <div className="flex flex-col gap-2 rounded-chip border border-thread bg-surface p-3">
          <p className="text-sm font-semibold">
            {capital(noun)} {selected + 1}
            {pages.length > 1 && <span className="font-normal text-ink-soft"> · page {boxes[selected].page + 1}</span>}
          </p>
          {/* Three groups (move, size, remove) that each wrap as a whole, so no group is split across lines. */}
          <div role="toolbar" aria-label={`${capital(noun)} ${selected + 1}`} className="flex flex-wrap gap-x-4 gap-y-2">
            <div className="flex gap-2">
              {tool(selected, 'Move', 'left', ArrowLeft, (s) => nudge(selected, -step(s), 0))}
              {tool(selected, 'Move', 'right', ArrowRight, (s) => nudge(selected, step(s), 0))}
              {tool(selected, 'Move', 'up', ArrowUp, (s) => nudge(selected, 0, -step(s)))}
              {tool(selected, 'Move', 'down', ArrowDown, (s) => nudge(selected, 0, step(s)))}
            </div>
            <div className="flex flex-wrap gap-2">
              {tool(selected, 'Make', 'bigger', ZoomIn, () => scale(selected, GROW, GROW))}
              {tool(selected, 'Make', 'smaller', ZoomOut, () => scale(selected, SHRINK, SHRINK))}
              {!lock(boxes[selected]) && (
                <>
                  {tool(selected, 'Make', 'wider', ChevronsLeftRight, () => scale(selected, GROW, 1))}
                  {tool(selected, 'Make', 'narrower', ChevronsRightLeft, () => scale(selected, SHRINK, 1))}
                  {tool(selected, 'Make', 'taller', ChevronsUpDown, () => scale(selected, 1, GROW))}
                  {tool(selected, 'Make', 'shorter', ChevronsDownUp, () => scale(selected, 1, SHRINK))}
                </>
              )}
            </div>
            {!single && <div className="flex gap-2">{tool(selected, 'Remove', '', Trash2, () => remove(selected))}</div>}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(!single || !boxes.length) && (
          <Button variant="secondary" onClick={() => add(newBox(page, 0.5, 0.5))}>
            Add {noun} here
          </Button>
        )}
        {!single && boxes.length > 1 && (
          <Button variant="ghost" onClick={removeAll}>
            Remove all {boxes.length}
          </Button>
        )}
        {undo && (
          <Button variant="ghost" onClick={() => (onChange(undo.boxes), setUndo(null))}>
            <Undo2 className="size-4" aria-hidden /> Undo
          </Button>
        )}
        {!single && pages.length > 1 && boxes.length > 0 && (
          <span className="text-sm text-ink-soft">
            {count(onThisPage, noun)} on this page, {boxes.length} in all
          </span>
        )}
      </div>
      <p aria-live="polite" className="sr-only">{undo?.said ?? ''}</p>
    </div>
  );
}

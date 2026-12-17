import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import '@fontsource/dancing-script/600.css';
import { Button } from '../ui/Button';
import { inkBounds, readSaved, whiteToAlpha, writeSaved } from './signature';

const W = 600;
const H = 200;
const INK = '#1F1B23';
const SCRIPT = '600 96px "Dancing Script"';
const DATE_FONT = '28px "Instrument Sans Variable"';
const DATE_GAP = 36;

type Mode = 'draw' | 'type' | 'upload' | 'saved';

interface Props {
  /** The trimmed signature as a PNG and its width ÷ height, or `null` when nothing is made yet. */
  onChange: (png: Uint8Array | null, aspect: number) => void;
}

const today = () => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date());

const alphaChannel = ({ data, width, height }: ImageData) => Uint8ClampedArray.from({ length: width * height }, (_, i) => data[i * 4 + 3]);

/** Copies the ink canvas (plus the date, if asked), trims it, and returns the PNG. */
async function exportPng(ink: HTMLCanvasElement, withDate: boolean) {
  const bounds = inkBounds(alphaChannel(ink.getContext('2d')!.getImageData(0, 0, W, H)), W, H, 0);
  if (!bounds) return null;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H + DATE_GAP + 8;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(ink, 0, 0);
  if (withDate) {
    ctx.font = DATE_FONT;
    ctx.fillStyle = INK;
    ctx.textBaseline = 'top';
    ctx.fillText(today(), bounds.x, bounds.y + bounds.h + 8);
  }
  const trim = inkBounds(alphaChannel(ctx.getImageData(0, 0, out.width, out.height)), out.width, out.height);
  if (!trim) return null;
  const final = document.createElement('canvas');
  final.width = trim.w;
  final.height = trim.h;
  final.getContext('2d')!.drawImage(out, trim.x, trim.y, trim.w, trim.h, 0, 0, trim.w, trim.h);
  const blob = await new Promise<Blob | null>((done) => final.toBlob(done, 'image/png'));
  if (!blob) return null;
  return { png: new Uint8Array(await blob.arrayBuffer()), aspect: trim.w / trim.h, dataUrl: final.toDataURL('image/png') };
}

/** Draws `source` into the canvas scaled to fit and centred. */
function drawFitted(ctx: CanvasRenderingContext2D, source: CanvasImageSource, w: number, h: number) {
  const scale = Math.min(W / w, H / h, 1);
  ctx.drawImage(source, (W - w * scale) / 2, (H - h * scale) / 2, w * scale, h * scale);
}

/** Make a signature by drawing, typing or uploading one; trimmed to the ink, optionally remembered on this device. */
export function SignaturePad({ onChange }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [saved, setSaved] = useState(readSaved);
  const [mode, setMode] = useState<Mode>(saved ? 'saved' : 'draw');
  const [name, setName] = useState('');
  const [upload, setUpload] = useState<File>();
  const [withDate, setWithDate] = useState(false);
  const [remember, setRemember] = useState(false);
  const latest = useRef(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const rememberNow = useRef(remember);
  rememberNow.current = remember;

  const emit = useCallback(async () => {
    const run = ++latest.current;
    const out = canvas.current && (await exportPng(canvas.current, withDate));
    if (run !== latest.current) return; // a newer change got there first
    if (!out) return onChange(null, 1);
    onChange(out.png, out.aspect);
    if (rememberNow.current) {
      writeSaved(out.dataUrl);
      setSaved(out.dataUrl);
    }
  }, [onChange, withDate]);

  // Paint the chosen source onto a clean canvas. Drawing paints itself, stroke by stroke.
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!;
    let live = true;
    ctx.clearRect(0, 0, W, H);
    const finish = () => live && void emit();
    if (mode === 'type') {
      void document.fonts.load(SCRIPT).then(() => {
        if (!live) return;
        ctx.font = SCRIPT;
        ctx.fillStyle = INK;
        ctx.textBaseline = 'middle';
        const text = name.trim();
        const fit = text ? Math.min(1, (W - 40) / ctx.measureText(text).width) : 1;
        ctx.font = `600 ${Math.round(96 * fit)}px "Dancing Script"`;
        ctx.fillText(text, 20, H / 2);
        finish();
      });
    } else if (mode === 'upload' && upload) {
      void createImageBitmap(upload).then((bitmap) => {
        if (!live) return;
        drawFitted(ctx, bitmap, bitmap.width, bitmap.height);
        const px = ctx.getImageData(0, 0, W, H);
        if (whiteToAlpha(px.data)) ctx.putImageData(px, 0, 0);
        finish();
      }, () => finish());
    } else if (mode === 'saved' && saved) {
      const img = new Image();
      img.onload = () => {
        if (!live) return;
        drawFitted(ctx, img, img.width, img.height);
        finish();
      };
      img.src = saved;
    } else finish();
    return () => void (live = false);
    // `saved` is read once when the Saved tab is picked; saving a new one must not repaint over itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, name, upload]);

  // The date applies to whatever is already made.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) firstRun.current = false;
    else void emit();
  }, [emit]);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };
  const ctx2d = () => {
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineCap = ctx.lineJoin = 'round';
    return ctx;
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = point(e);
    const ctx = ctx2d();
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(last.current.x + 0.01, last.current.y); // a tap leaves a dot
    ctx.stroke();
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = point(e);
    const ctx = ctx2d();
    const mid = { x: (last.current.x + p.x) / 2, y: (last.current.y + p.y) / 2 };
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.quadraticCurveTo(last.current.x, last.current.y, mid.x, mid.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };
  const up = () => {
    if (!last.current) return;
    last.current = null;
    void emit();
  };

  const clear = () => {
    canvas.current!.getContext('2d')!.clearRect(0, 0, W, H);
    void emit();
  };
  const forget = () => {
    writeSaved(null);
    setSaved(null);
    setRemember(false);
    if (mode === 'saved') setMode('draw');
  };
  const toggleRemember = (on: boolean) => {
    setRemember(on);
    rememberNow.current = on;
    if (on) void emit();
    else writeSaved(null);
  };

  const modes: [Mode, string][] = [['draw', 'Draw'], ['type', 'Type'], ['upload', 'Upload'], ...(saved ? [['saved', 'Saved'] as [Mode, string]] : [])];
  const field = 'h-12 rounded-[0.875rem] border border-thread bg-silk px-4 font-normal text-mulberry';

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Signature" className="flex flex-wrap gap-2">
        {modes.map(([id, label]) => (
          <label key={id} className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-thread bg-surface px-4 font-semibold has-[:checked]:border-mulberry has-[:checked]:bg-thread">
            <input type="radio" name="signature-mode" checked={mode === id} onChange={() => setMode(id)} className="size-4 accent-mulberry" />
            {label}
          </label>
        ))}
      </div>

      {mode === 'type' && (
        <label className="flex flex-col gap-1.5 font-semibold">
          Your name
          <input type="text" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </label>
      )}
      {mode === 'upload' && (
        <input type="file" accept="image/png,image/jpeg" aria-label="Upload a signature image" onChange={(e) => setUpload(e.target.files?.[0])} className="text-sm" />
      )}

      <canvas
        ref={canvas}
        width={W}
        height={H}
        aria-label="Signature drawing area"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className={`w-full max-w-xl rounded-chip border border-thread bg-silk ${mode === 'draw' ? 'cursor-crosshair touch-none' : ''}`}
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {mode === 'draw' && <Button variant="secondary" onClick={clear}>Clear</Button>}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
          <input type="checkbox" checked={withDate} onChange={(e) => setWithDate(e.target.checked)} className="size-5 accent-mulberry" />
          Add today's date
        </label>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
          <input type="checkbox" checked={remember} onChange={(e) => toggleRemember(e.target.checked)} className="size-5 accent-mulberry" />
          Remember on this device
        </label>
        {saved && <Button variant="ghost" onClick={forget}>Forget saved signature</Button>}
      </div>
    </div>
  );
}

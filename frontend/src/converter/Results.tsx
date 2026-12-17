import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import type { OutputFile } from '../convert/types';
import { buttonClass } from '../ui/Button';
import { canShare, shareFiles } from './share';
import { formatSize } from './FileList';

/** Object URLs for files, made and revoked inside one effect: StrictMode's dev remount then gets fresh URLs instead of revoked ones. */
export function useObjectUrls(files: OutputFile[]): (string | undefined)[] {
  const [made, setMade] = useState<{ files: OutputFile[]; urls: string[] }>();
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(new Blob([f.bytes], { type: f.mime })));
    setMade({ files, urls });
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);
  return made?.files === files ? made.urls : [];
}

/** The size line: just the size, or "before → after (−NN%)" for tools that show a saving. */
function sizeLine({ bytes, sourceBytes, note }: OutputFile): string {
  const after = bytes.byteLength;
  let line = formatSize(after);
  if (sourceBytes !== undefined) {
    const change = after >= sourceBytes ? 'no change' : `(−${Math.max(1, Math.round((1 - after / sourceBytes) * 100))}%)`;
    line = `${formatSize(sourceBytes)} → ${line} ${change}`;
  }
  return note ? `${line} · ${note}` : line;
}

export function Results({ files }: { files: OutputFile[] }) {
  const urls = useObjectUrls(files);
  const shareable = useMemo(() => canShare(files.slice(0, 1)), [files]);
  // The convert button just went away: take focus to what replaced it, for keyboard and screen-reader users.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []); // the drop card above shows the moment; keep it in view
  return (
    <section aria-label="Results">
      <h3 ref={heading} tabIndex={-1} className="mb-3 text-lg focus:outline-none">{files.length === 1 ? 'Your file' : `Your ${files.length} files`}</h3>
      <ul className="flex flex-col divide-y divide-thread rounded-panel border border-thread bg-surface">
        {files.map((f, i) => (
          <li key={f.name} className="flex min-h-16 items-center gap-3 py-2 pr-2 pl-3">
            {f.mime.startsWith('image/') && !f.mime.includes('tiff') ? (
              <img src={urls[i]} alt="" className="size-12 shrink-0 rounded-xl bg-thread object-cover" />
            ) : (
              <span aria-hidden className="ext grid size-12 shrink-0 place-items-center rounded-xl bg-thread text-[0.8rem]">
                .{f.name.split('.').pop()}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{f.name}</span>
              <span className="text-sm text-ink-soft">{sizeLine(f)}</span>
            </span>
            {shareable && (
              <button type="button" onClick={() => shareFiles([f])} aria-label={`Share ${f.name}`} className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-thread">
                <Share2 className="size-5" />
              </button>
            )}
            <a href={urls[i]} download={f.name} aria-label={`Download ${f.name}`} className={buttonClass('secondary', 'md', 'px-4')}>
              <Download className="size-4" aria-hidden />
              <span className="hidden sm:inline">Download</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

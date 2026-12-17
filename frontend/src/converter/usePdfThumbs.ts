import { useEffect, useState } from 'react';
import { runJob } from '../convert/runner';
import { toConvertError } from '../convert/errors';
import type { OutputFile } from '../convert/types';

interface Thumbs {
  thumbs: OutputFile[];
  error?: { code: string; message: string };
}

/**
 * One JPG per page of a PDF, longest side `maxPx`, as the pages are shown (rotation applied).
 * A password error comes back as `error` so the caller can ask for it and pass it in.
 * shortcut: every page renders up front, upgrade to on-demand pages if long PDFs feel slow.
 */
export function usePdfThumbs(file: File, password: string | undefined, maxPx: number): Thumbs {
  const [state, setState] = useState<Thumbs>({ thumbs: [] });
  useEffect(() => {
    let live = true;
    setState({ thumbs: [] });
    file
      .arrayBuffer()
      .then((bytes) => runJob('pdf', { kind: 'action', action: 'thumbnails', from: 'pdf', files: [{ name: file.name, bytes }], options: { password, maxPx } }, () => {}))
      .then(
        (thumbs) => live && setState({ thumbs }),
        (e) => live && setState({ thumbs: [], error: toConvertError(e) }),
      );
    return () => void (live = false);
  }, [file, password, maxPx]);
  return state;
}

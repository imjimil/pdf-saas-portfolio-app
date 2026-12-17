// Runs inside office-host.html, a hidden same-origin frame. Its own CSP allows the `eval` that
// LibreOffice's embind bindings need; WebKit gives workers their creator's CSP, so LibreOffice's
// worker must be created here rather than from the strict main page.
import { toConvertError } from '../../convert/errors';
import type { FromWorker, ToWorker } from '../../convert/types';
import { run } from './index';

const post = (msg: FromWorker | { type: 'ready' }, transfer: Transferable[] = []) => parent.postMessage(msg, location.origin, transfer);

addEventListener('message', async (e: MessageEvent<ToWorker>) => {
  if (e.origin !== location.origin || e.source !== parent) return;
  const { id, job } = e.data;
  try {
    const files = await run(job, (value, label) => post({ id, type: 'progress', value, label }));
    post({ id, type: 'done', files }, files.map((f) => f.bytes));
  } catch (err) {
    const c = toConvertError(err);
    post({ id, type: 'error', code: c.code, message: c.message });
  }
});
post({ type: 'ready' });

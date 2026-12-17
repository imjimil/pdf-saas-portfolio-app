import type { FromWorker, ToWorker } from './types';
import type { WorkerLike } from './runner';

/**
 * Runs an engine in a hidden same-origin frame behind the worker message protocol.
 * terminate() removes the frame, which also stops every worker it started.
 */
export function hostInFrame(src: string): WorkerLike {
  const frame = document.createElement('iframe');
  frame.src = src;
  frame.hidden = true;
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  const queue: [ToWorker, Transferable[]][] = [];
  let ready = false;
  const host: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg, transfer = []) {
      if (ready) frame.contentWindow!.postMessage(msg, location.origin, transfer);
      else queue.push([msg, transfer]);
    },
    terminate() {
      removeEventListener('message', listen);
      frame.remove();
    },
  };
  function listen(e: MessageEvent<FromWorker | { type: 'ready' }>) {
    if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
    if (e.data.type === 'ready') {
      ready = true;
      for (const [m, t] of queue.splice(0)) frame.contentWindow!.postMessage(m, location.origin, t);
    } else host.onmessage?.({ data: e.data } as MessageEvent<FromWorker>);
  }
  addEventListener('message', listen);
  frame.onerror = () => host.onerror?.(new ErrorEvent('error'));
  document.body.append(frame);
  return host;
}

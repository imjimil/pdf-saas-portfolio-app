import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../ui/Button';

export function UpdatePrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  const close = () => (setOfflineReady(false), setNeedRefresh(false));
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {(offlineReady || needRefresh) && (
        <div className="pointer-events-auto flex w-full max-w-md flex-wrap items-center gap-3 rounded-panel border border-thread bg-surface p-4 shadow-lg">
          <p className="min-w-0 flex-1 font-semibold">{needRefresh ? 'A new version of Cocoon is ready.' : 'Cocoon now works offline.'}</p>
          <div className="flex gap-2">
            {needRefresh && <Button size="md" onClick={() => updateServiceWorker(true)}>Update</Button>}
            <Button size="md" variant="secondary" onClick={close}>{needRefresh ? 'Not now' : 'OK'}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

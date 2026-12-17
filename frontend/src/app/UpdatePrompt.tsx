import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../ui/Button';

/**
 * Offers a new version when one has downloaded. Sits at the top: the bottom belongs to the converter's
 * action bar on phones. No "ready to work offline" notice: working offline is the default, not news.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
      {needRefresh && (
        <div className="pointer-events-auto flex w-full max-w-md flex-wrap items-center gap-3 rounded-panel border border-thread bg-surface p-4 shadow-lg">
          <p className="min-w-0 flex-1 font-semibold">A new version of Cocoon is ready.</p>
          <div className="flex gap-2">
            <Button size="md" onClick={() => updateServiceWorker(true)}>Update</Button>
            <Button size="md" variant="secondary" onClick={() => setNeedRefresh(false)}>Not now</Button>
          </div>
        </div>
      )}
    </div>
  );
}

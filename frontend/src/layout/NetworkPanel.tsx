import { useEffect, useState } from 'react';

interface Origin { origin: string; requests: number; bytes: number }

function snapshot(): Origin[] {
  const by = new Map<string, Origin>();
  for (const e of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
    const u = new URL(e.name, location.href);
    if (u.protocol === 'blob:' || u.protocol === 'data:') continue; // in-memory, never the network
    const o = by.get(u.origin) ?? { origin: u.origin, requests: 0, bytes: 0 };
    o.requests++;
    o.bytes += e.transferSize || e.encodedBodySize || 0;
    by.set(u.origin, o);
  }
  return [...by.values()].sort((a, b) => b.bytes - a.bytes);
}

const mb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

/** What this tab has actually downloaded, read from the browser's own Resource Timing records. */
export function NetworkPanel({ compact }: { compact?: boolean }) {
  const [origins, setOrigins] = useState(snapshot);
  useEffect(() => {
    const obs = new PerformanceObserver(() => setOrigins(snapshot()));
    obs.observe({ type: 'resource', buffered: true });
    return () => obs.disconnect();
  }, []);
  return (
    <section aria-label="Network activity" className="rounded-panel border border-thread bg-surface p-5 md:p-6">
      <h3 className="text-xl">What this page has downloaded</h3>
      <ul className="mt-4 divide-y divide-thread" data-testid="network-origins">
        {origins.map((o) => (
          <li key={o.origin} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
            <span className="font-semibold break-all">{o.origin === location.origin ? `${o.origin} (Cocoon)` : o.origin}</span>
            <span className="text-ink-soft">{o.requests} {o.requests === 1 ? 'file' : 'files'}, {mb(o.bytes)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-lg"><strong>Files uploaded: 0</strong></p>
      {!compact && (
        <p className="mt-1 text-ink-soft">
          This isn't a counter we keep. Cocoon has no upload code, and the page's security policy only lets it talk to its own site,
          so the browser would block any attempt to send your files elsewhere. The list above comes straight from your browser.
        </p>
      )}
    </section>
  );
}

// Imported into the generated service worker. Files shared to Burrow from another app (Android share
// sheet, installed desktop app) arrive as a POST to /share; keep them in Cache Storage on this device
// and open the app, which picks them up (src/convert/shared.ts). Nothing leaves the device.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || url.origin !== location.origin || url.pathname !== '/share') return;
  e.respondWith(
    (async () => {
      const form = await e.request.formData();
      const cache = await caches.open('cocoon-share');
      for (const k of await cache.keys()) await cache.delete(k);
      let i = 0;
      for (const f of form.getAll('files')) {
        if (!(f instanceof File)) continue;
        await cache.put(`/shared/${i++}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name) } }));
      }
      return Response.redirect('/?shared', 303);
    })(),
  );
});

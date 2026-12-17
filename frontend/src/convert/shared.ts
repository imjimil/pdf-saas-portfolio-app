/** Files another app shared to Burrow (see public/share-target.js). Read once, then removed. */
export async function takeSharedFiles(): Promise<File[]> {
  if (!('caches' in globalThis) || !(await caches.has('cocoon-share'))) return [];
  const cache = await caches.open('cocoon-share');
  const files: File[] = [];
  for (const req of await cache.keys()) {
    const r = await cache.match(req);
    if (r) files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') ?? 'shared file'), { type: r.headers.get('content-type') ?? '' }));
  }
  await caches.delete('cocoon-share');
  return files;
}

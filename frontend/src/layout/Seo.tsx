/** React 19 hoists these into <head>. */
export function Seo({ title, description, canonical }: { title: string; description: string; canonical: string }) {
  const site = import.meta.env.VITE_SITE_URL as string | undefined;
  return (
    <>
      <title>{title === 'Cocoon' ? 'Cocoon: private file converter' : `${title} · Cocoon`}</title>
      <meta name="description" content={description} />
      {site && <link rel="canonical" href={new URL(canonical, site).href} />}
    </>
  );
}

import type { MetadataRoute } from 'next';
import { SITE_URL, serverFetch } from '@/lib/seo';

// Built at request time (the services are not reachable while the image is built),
// from data cached for an hour: courses, categories, paths, level tests and offers
export const dynamic = 'force-dynamic';

interface Row { slug?: string; code?: string; published_at?: string | null; updated_at?: string | null; created_at?: string | null }

function date(r: Row): Date | undefined {
  const d = r.updated_at || r.published_at || r.created_at;
  return d ? new Date(d) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [courses, categories, paths, tracks, offers] = await Promise.all([
    serverFetch<Row[]>('course', '/public/courses?limit=2000', 3600),
    serverFetch<Row[]>('course', '/courses/categories', 3600),
    serverFetch<Row[]>('course', '/courses/paths/public', 3600),
    serverFetch<Row[]>('assessment', '/skills/tracks', 3600),
    serverFetch<Array<Row & { kind?: string }>>('commerce', '/offers/public', 3600),
  ]);

  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/search`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/skills`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/confidentialite`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];
  for (const c of categories ?? []) {
    if (c.slug) entries.push({ url: `${SITE_URL}/category/${c.slug}`, lastModified: date(c), changeFrequency: 'weekly', priority: 0.8 });
  }
  for (const p of paths ?? []) {
    if (p.slug) entries.push({ url: `${SITE_URL}/paths/${p.slug}`, lastModified: date(p), changeFrequency: 'monthly', priority: 0.9 });
  }
  for (const c of courses ?? []) {
    if (c.slug) entries.push({ url: `${SITE_URL}/catalog/${c.slug}`, lastModified: date(c), changeFrequency: 'monthly', priority: 0.8 });
  }
  for (const t of tracks ?? []) {
    if (t.code) entries.push({ url: `${SITE_URL}/skills/${t.code}`, changeFrequency: 'monthly', priority: 0.6 });
  }
  for (const o of offers ?? []) {
    if (o.code) entries.push({ url: `${SITE_URL}/shop/${o.code}`, changeFrequency: 'monthly', priority: 0.5 });
  }
  return entries;
}

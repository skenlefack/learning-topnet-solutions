// ============================================================================
// Topnet Solutions Academy — SEO helpers (server side)
// Site URL, data reads from the backend services during server rendering,
// and schema.org structured data (JSON-LD).
// ============================================================================

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://learning.topnet-solutions.com').replace(/\/$/, '');
export const SITE_NAME = 'Topnet Solutions Academy';
export const DEFAULT_DESCRIPTION =
  'Formations en ligne certifiantes en informatique et numérique au Cameroun et en Afrique : bureautique, réseaux, cybersécurité, cloud, développement, données et IA. Cours, parcours métiers, tests de niveau et préparation aux certifications.';
export const DEFAULT_IMAGE = '/elearning-topnet.jpg';

/** The backend services, called directly from the server (same hosts as the /api rewrites) */
const SERVICES = { course: 4001, assessment: 4003, commerce: 4005 } as const;
type Service = keyof typeof SERVICES;

function serviceUrl(service: Service, path: string): string {
  const host = process.env.NODE_ENV === 'production' ? `academy-${service}` : 'localhost';
  return `http://${host}:${SERVICES[service]}${path}`;
}

/**
 * Reads a public endpoint while rendering on the server. Cached for 10 minutes;
 * returns null on any failure so a page never breaks because of SEO data.
 */
export async function serverFetch<T>(service: Service, path: string, revalidate = 600): Promise<T | null> {
  try {
    // revalidate 0: read fresh, bypassing the cache
    const res = await fetch(serviceUrl(service, path), revalidate > 0 ? { next: { revalidate } } : { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as T | null;
  } catch {
    return null;
  }
}

/**
 * The fields of a course that list pages show. Data passed from the server to a
 * client component is embedded in the page: the rich description (metadata)
 * and the keywords alone weigh more than everything else.
 */
export function slimCourse(c: any) {
  const {
    id, slug, title, description, level, estimated_hours, thumbnail_url, published_at, created_at,
    category_id, is_paid, price, currency, module_count, enrollment_count,
  } = c;
  return {
    id, slug, title, description, level, estimated_hours, thumbnail_url, published_at, created_at,
    category_id, is_paid, price, currency, module_count, enrollment_count,
  };
}

export function text(t: Record<string, string> | string | undefined | null, lang = 'fr'): string {
  if (!t) return '';
  if (typeof t === 'string') return t;
  return t[lang] || t.fr || t.en || Object.values(t)[0] || '';
}

/** A meta description: plain text, at most ~160 characters, cut on a word */
export function describe(raw: string, max = 160): string {
  const plain = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30)).replace(/[,;:.\s]+$/, '')}…`;
}

export function absolute(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('http') ? url : `${SITE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

const LEVELS: Record<string, string> = {
  beginner: 'Débutant', intermediate: 'Intermédiaire', advanced: 'Avancé', expert: 'Expert',
};
export const levelLabel = (level: string) => LEVELS[level] || level;

export const organizationLd = {
  '@type': 'EducationalOrganization',
  '@id': `${SITE_URL}/#organization`,
  name: 'Topnet Solutions',
  alternateName: SITE_NAME,
  url: 'https://topnet-solutions.com',
  logo: `${SITE_URL}/logo-topnet.jpg`,
  areaServed: ['CM', 'Afrique'],
};

export function breadcrumbLd(items: Array<{ name: string; url: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem', position: i + 1, name: item.name, item: absolute(item.url),
    })),
  };
}

/** schema.org Course, with the offer when the course is sold on its own or is free */
export function courseLd(c: {
  slug: string; title: Record<string, string>; description: Record<string, string>; level: string;
  estimated_hours?: number | string | null; thumbnail_url?: string | null; is_paid?: boolean;
  price?: number | null; currency?: string; tags?: string[]; modules?: Array<{ title: Record<string, string> }>;
}) {
  const hours = c.estimated_hours == null ? null : Number(c.estimated_hours);
  const offer = !c.is_paid
    ? { '@type': 'Offer', category: 'Free', price: 0, priceCurrency: c.currency || 'XAF' }
    : c.price
      ? { '@type': 'Offer', category: 'Paid', price: c.price, priceCurrency: c.currency || 'XAF' }
      : { '@type': 'Offer', category: 'Paid' };
  return {
    '@type': 'Course',
    '@id': `${SITE_URL}/catalog/${c.slug}#course`,
    name: text(c.title),
    description: describe(text(c.description), 500),
    url: `${SITE_URL}/catalog/${c.slug}`,
    image: absolute(c.thumbnail_url),
    inLanguage: 'fr',
    educationalLevel: levelLabel(c.level),
    keywords: c.tags?.join(', ') || undefined,
    teaches: c.modules?.slice(0, 8).map((m) => text(m.title)).filter(Boolean),
    provider: { '@id': `${SITE_URL}/#organization` },
    offers: { ...offer, url: `${SITE_URL}/catalog/${c.slug}`, availability: 'https://schema.org/InStock' },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'Online',
      courseWorkload: hours ? `PT${Math.round(hours)}H` : undefined,
    },
  };
}

/** Serialises JSON-LD for a <script> tag (escapes "<" so content cannot close the tag) */
export function jsonLd(data: object | object[]): string {
  const graph = Array.isArray(data) ? data : [data];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

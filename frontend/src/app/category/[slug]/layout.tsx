// Category page: its own title and description, and the list of its courses
// as schema.org data (an ItemList of Course), read on the server
import type { Metadata } from 'next';
import JsonLd from '@/app/_components/JsonLd';
import { serverFetch, text, describe, breadcrumbLd, SITE_URL, SITE_NAME, DEFAULT_IMAGE } from '@/lib/seo';

interface Props { params: { slug: string }; children: React.ReactNode }

async function load(slug: string) {
  const find = (list: any[] | null) => list?.find((c) => c.slug === slug || c.id === slug) ?? null;
  // A category created or renamed since the list was cached: read it again, fresh
  const category = find(await serverFetch<any[]>('course', '/courses/categories'))
    ?? find(await serverFetch<any[]>('course', '/courses/categories', 0));
  const courses = category
    ? await serverFetch<any[]>('course', `/public/courses?categoryId=${category.id}&limit=100&lang=fr`)
    : null;
  return { category, courses: courses ?? [] };
}

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const { category, courses } = await load(params.slug);
  if (!category) return { title: 'Catégorie introuvable', robots: { index: false } };
  const name = text(category.name);
  const description = describe(
    `${courses.length} formations en ligne en ${name.toLowerCase()} : ${courses.slice(0, 4).map((c) => text(c.title).split(' : ')[0]).join(', ')}… Cours certifiants, du niveau débutant à expert.`,
  );
  const url = `/category/${category.slug}`;
  return {
    title: `Formations ${name}`,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title: `Formations ${name}`, description, siteName: SITE_NAME, locale: 'fr_FR', images: [{ url: DEFAULT_IMAGE }] },
  };
}

export default async function CategoryLayout({ params, children }: Props) {
  const { category, courses } = await load(params.slug);
  return (
    <>
      {category && (
        <JsonLd
          data={[
            {
              '@type': 'ItemList',
              name: `Formations ${text(category.name)}`,
              numberOfItems: courses.length,
              itemListElement: courses.map((c, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                url: `${SITE_URL}/catalog/${c.slug}`,
                name: text(c.title),
              })),
            },
            breadcrumbLd([
              { name: 'Accueil', url: '/' },
              { name: text(category.name), url: `/category/${category.slug}` },
            ]),
          ]}
        />
      )}
      {children}
    </>
  );
}

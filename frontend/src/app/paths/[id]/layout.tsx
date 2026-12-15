// Learning path page: its own title and description, and schema.org data
// (a Course made of the path's courses), read on the server
import type { Metadata } from 'next';
import JsonLd from '@/app/_components/JsonLd';
import { serverFetch, text, describe, absolute, breadcrumbLd, SITE_URL, SITE_NAME, DEFAULT_IMAGE } from '@/lib/seo';

interface Props { params: { id: string }; children: React.ReactNode }

async function load(id: string) {
  return serverFetch<any>('course', `/courses/paths/${encodeURIComponent(id)}`);
}

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const path = await load(params.id);
  if (!path) return { title: 'Parcours introuvable', robots: { index: false } };
  const title = text(path.title);
  const count = path.courses?.length ?? 0;
  const description = describe(
    `${text(path.description)} ${count} cours, ${path.estimated_hours ? `${Number(path.estimated_hours)} heures, ` : ''}projet final et certificat.`,
  );
  const url = `/paths/${path.slug}`;
  const image = absolute(path.thumbnail_url) ?? DEFAULT_IMAGE;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title, description, siteName: SITE_NAME, locale: 'fr_FR', images: [{ url: image }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function PathLayout({ params, children }: Props) {
  const path = await load(params.id);
  return (
    <>
      {path && (
        <JsonLd
          data={[
            {
              '@type': 'Course',
              '@id': `${SITE_URL}/paths/${path.slug}#course`,
              name: text(path.title),
              description: describe(text(path.description), 500),
              url: `${SITE_URL}/paths/${path.slug}`,
              inLanguage: 'fr',
              provider: { '@id': `${SITE_URL}/#organization` },
              educationalCredentialAwarded: 'Certificat Topnet Solutions',
              hasCourseInstance: {
                '@type': 'CourseInstance',
                courseMode: 'Online',
                courseWorkload: path.estimated_hours ? `PT${Math.round(Number(path.estimated_hours))}H` : undefined,
              },
              hasPart: (path.courses ?? []).map((c: any) => ({
                '@type': 'Course',
                name: text(c.title),
                url: `${SITE_URL}/catalog/${c.slug}`,
              })),
            },
            breadcrumbLd([
              { name: 'Accueil', url: '/' },
              { name: text(path.title), url: `/paths/${path.slug}` },
            ]),
          ]}
        />
      )}
      {children}
    </>
  );
}

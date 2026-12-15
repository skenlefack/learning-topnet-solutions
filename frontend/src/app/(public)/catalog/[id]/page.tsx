// ============================================================================
// Topnet Solutions Academy — Public course page
// Read on the server: its own title, description, canonical URL and social
// card, schema.org Course and breadcrumb data, and the full presentation and
// program in the HTML sent to search engines.
// ============================================================================
import type { Metadata } from 'next';
import CourseDetail from './CourseDetail';
import JsonLd from '@/app/_components/JsonLd';
import { serverFetch, text, describe, absolute, courseLd, breadcrumbLd, levelLabel, SITE_NAME } from '@/lib/seo';

interface Props { params: { id: string } }

async function loadCourse(id: string): Promise<any | null> {
  return serverFetch<any>('course', `/public/courses/${encodeURIComponent(id)}?lang=fr`);
}

async function loadCategory(categoryId: string | null): Promise<{ name: Record<string, string>; slug: string } | null> {
  if (!categoryId) return null;
  const categories = await serverFetch<any[]>('course', '/courses/categories');
  return categories?.find((c) => c.id === categoryId) ?? null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await loadCourse(params.id);
  if (!course) return { title: 'Cours introuvable', robots: { index: false } };
  const title = text(course.title);
  const hours = course.estimated_hours ? ` · ${Number(course.estimated_hours)} h` : '';
  const description = describe(`${text(course.description)} Niveau ${levelLabel(course.level).toLowerCase()}${hours}, en ligne, avec certificat.`);
  const url = `/catalog/${course.slug}`;
  const image = absolute(course.thumbnail_url);
  return {
    // Short form of long titles ("Excel essentiel : tableaux…" keeps its first part)
    title: title.length > 60 ? title.split(' : ')[0] : title,
    description,
    keywords: course.tags,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      url,
      title,
      description,
      siteName: SITE_NAME,
      locale: 'fr_FR',
      images: image ? [{ url: image, width: 1280, height: 720, alt: title }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description, images: image ? [image] : undefined },
  };
}

export default async function CoursePage({ params }: Props) {
  const course = await loadCourse(params.id);
  const category = course ? await loadCategory(course.category_id) : null;
  return (
    <>
      {course && (
        <JsonLd
          data={[
            courseLd(course),
            breadcrumbLd([
              { name: 'Accueil', url: '/' },
              ...(category ? [{ name: text(category.name), url: `/category/${category.slug}` }] : []),
              { name: text(course.title), url: `/catalog/${course.slug}` },
            ]),
          ]}
        />
      )}
      <CourseDetail initialCourse={course ?? undefined} />
    </>
  );
}

// ============================================================================
// Topnet Solutions Academy — Category page (public)
// The category, its courses and the sidebar lists are read on the server, so
// the HTML sent to search engines holds every course with its link.
// ============================================================================
import CategoryView from './CategoryView';
import { serverFetch } from '@/lib/seo';
import { loadCategory } from './data';

export default async function CategoryPage({ params }: { params: { slug: string } }) {
  const [{ category, categories, courses }, allCourses] = await Promise.all([
    loadCategory(params.slug),
    serverFetch<any[]>('course', '/public/courses?limit=100&lang=fr'),
  ]);
  return (
    <CategoryView
      initial={category ? { category, categories, courses, allCourses: allCourses ?? [] } : undefined}
    />
  );
}

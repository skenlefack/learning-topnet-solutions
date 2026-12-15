// ============================================================================
// Topnet Solutions Academy — Category page (public)
// The category, its courses and the sidebar lists are read on the server, so
// the HTML sent to search engines holds every course with its link.
// ============================================================================
import CategoryView from './CategoryView';
import { serverFetch, slimCourse } from '@/lib/seo';
import { loadCategory } from './data';

const SIDEBAR_SIZE = 5;

export default async function CategoryPage({ params }: { params: { slug: string } }) {
  const [{ category, categories, courses }, all] = await Promise.all([
    loadCategory(params.slug),
    serverFetch<any[]>('course', '/public/courses?limit=100&lang=fr'),
  ]);
  // The sidebar shows the latest and the most popular courses: only those are sent
  const list = all ?? [];
  const latest = [...list].sort((a, b) =>
    new Date(b.created_at || b.published_at || 0).getTime() - new Date(a.created_at || a.published_at || 0).getTime(),
  ).slice(0, SIDEBAR_SIZE);
  const popular = [...list].sort((a, b) => (b.enrollment_count || 0) - (a.enrollment_count || 0)).slice(0, SIDEBAR_SIZE);
  const sidebar = [...new Map([...latest, ...popular].map((c) => [c.id, c])).values()];
  return (
    <CategoryView
      initial={category ? {
        category,
        categories,
        courses: courses.map(slimCourse),
        allCourses: sidebar.map(slimCourse),
      } : undefined}
    />
  );
}

// Category data read on the server, shared by the layout (metadata, JSON-LD)
// and the page (content). Identical requests are deduplicated by Next.
import { serverFetch } from '@/lib/seo';

export async function loadCategory(slug: string) {
  const find = (list: any[] | null) => list?.find((c) => c.slug === slug || c.id === slug) ?? null;
  const cached = await serverFetch<any[]>('course', '/courses/categories');
  let categories = cached ?? [];
  let category = find(cached);
  if (!category) {
    // A category created or renamed since the list was cached: read it again, fresh
    const fresh = await serverFetch<any[]>('course', '/courses/categories', 0);
    categories = fresh ?? categories;
    category = find(fresh);
  }
  const courses = category
    ? await serverFetch<any[]>('course', `/public/courses?categoryId=${category.id}&limit=100&lang=fr`)
    : null;
  return { category, categories, courses: courses ?? [] };
}

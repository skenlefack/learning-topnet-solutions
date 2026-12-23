// ============================================================================
// Topnet Academy mobile — data hooks (TanStack Query)
// Cached in memory so tabs switch instantly; refetched when stale.
// ============================================================================
import { QueryClient, useQuery } from '@tanstack/react-query';

import { apiData } from '@/lib/api';
import type { Category, CourseDetail, CourseSummary, LocalText, PopularPath } from '@/lib/content';
import { isNetworkError, offlineCourseDetail, offlineEnrollments, saveEnrollments } from '@/lib/offline';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60_000, retry: 1 },
  },
});

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: () => apiData<Category[]>('/courses/categories'),
  });
}

export function usePopularPaths() {
  return useQuery({
    queryKey: ['paths', 'popular'],
    queryFn: () => apiData<PopularPath[]>('/courses/paths/popular', { params: { limit: 5 }, auth: false }),
  });
}

export function useCourses(params: { categoryId?: string; search?: string; level?: string; limit?: number }) {
  return useQuery({
    queryKey: ['courses', params],
    queryFn: () =>
      apiData<CourseSummary[]>('/public/courses', {
        params: { lang: 'fr', limit: params.limit ?? 100, ...params },
        auth: false,
      }),
  });
}

interface SearchResult {
  courses: {
    id: string;
    slug: string;
    title: LocalText;
    description: LocalText;
    level: string | null;
    estimatedHours: number | null;
    isPaid: boolean;
    thumbnailUrl: string | null;
  }[];
  paths: {
    id: string;
    slug: string;
    title: LocalText;
    description: LocalText;
    estimatedHours: number | null;
    courseCount: number;
  }[];
}

/** The website's ranked, accent-insensitive search, mapped to the card shapes */
export function useSearch(q: string) {
  return useQuery({
    queryKey: ['search', q],
    queryFn: async () => {
      const r = await apiData<SearchResult>('/public/search', { params: { q }, auth: false });
      return {
        courses: r.courses.map<CourseSummary>((c) => ({
          id: c.id,
          slug: c.slug,
          title: c.title,
          description: c.description,
          level: c.level,
          estimated_hours: c.estimatedHours,
          thumbnail_url: c.thumbnailUrl,
          category_id: null,
          is_paid: c.isPaid,
        })),
        paths: r.paths,
      };
    },
    enabled: q.trim().length >= 2,
    placeholderData: (prev) => prev,
  });
}

export interface Enrollment {
  id: string;
  course_id: string;
  status: 'active' | 'completed' | 'paused' | 'expired';
  progress_percent: string | number | null;
  title: LocalText;
  slug: string;
  level: string | null;
  thumbnail_url: string | null;
  estimated_hours: string | number | null;
  total_lessons: number;
  completed_lessons: number;
  updated_at: string;
}

/** The signed-in learner's courses, most recently active first */
export function useEnrollments(enabled: boolean) {
  return useQuery({
    queryKey: ['enrollments'],
    queryFn: async () => {
      try {
        const list = await apiData<Enrollment[]>('/learning/enrollments');
        void saveEnrollments(list);
        return list;
      } catch (err) {
        // Offline launch: the list as last seen
        const saved = isNetworkError(err) ? await offlineEnrollments<Enrollment[]>() : null;
        if (!saved) throw err;
        return saved;
      }
    },
    enabled,
    staleTime: 30_000,
  });
}

export function usePath(slug: string | undefined) {
  return useQuery({
    queryKey: ['path', slug],
    queryFn: () => apiData<PathDetail>(`/courses/paths/${encodeURIComponent(slug!)}`, { auth: false }),
    enabled: !!slug,
  });
}

export interface PathDetail {
  id: string;
  slug: string;
  title: LocalText;
  description: LocalText;
  estimated_hours: string | number | null;
  passing_score: number | null;
  tags: string[];
  courses: (CourseSummary & { sort_order: number; is_required: boolean })[];
}

export function useCourse(idOrSlug: string | undefined) {
  return useQuery({
    queryKey: ['course', idOrSlug],
    queryFn: async () => {
      try {
        return await apiData<CourseDetail>(`/public/courses/${encodeURIComponent(idOrSlug!)}`, {
          params: { lang: 'fr' },
          auth: false,
        });
      } catch (err) {
        const saved = isNetworkError(err) ? await offlineCourseDetail(idOrSlug!) : null;
        if (!saved) throw err;
        return saved;
      }
    },
    enabled: !!idOrSlug,
  });
}

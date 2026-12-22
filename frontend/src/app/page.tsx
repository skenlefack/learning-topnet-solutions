// ============================================================================
// Topnet Solutions Academy — Home / Landing Page
// Public landing page — middleware redirects authenticated users to /dashboard.
// Categories, latest courses and paths are read on the server, so the page
// sent to search engines already lists them with their links.
// ============================================================================
import type { Metadata } from 'next';
import LandingPage from './_components/LandingPage';
import { LandingDataProvider } from './_components/LandingData';
import { serverFetch, slimCourse } from '@/lib/seo';
import { toPopularPaths } from '@/lib/popular-paths';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  const [categories, courses, paths, popular, offers] = await Promise.all([
    serverFetch<any[]>('course', '/courses/categories'),
    serverFetch<any[]>('course', '/public/courses?limit=6&lang=fr'),
    serverFetch<any[]>('course', '/courses/paths/public'),
    serverFetch<any[]>('course', '/courses/paths/popular?limit=5'),
    serverFetch<any[]>('commerce', '/offers/public'),
  ]);
  const popularPaths = popular && offers ? toPopularPaths(popular, offers) : null;
  return (
    <LandingDataProvider value={{ categories, courses: courses?.map(slimCourse) ?? null, paths, popularPaths }}>
      <LandingPage />
    </LandingDataProvider>
  );
}

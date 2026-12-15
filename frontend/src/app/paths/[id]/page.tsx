// ============================================================================
// Topnet Solutions Academy — Learning path page (public)
// The path, its courses and the offers are read on the server, so the HTML
// sent to search engines holds the whole program with its links.
// ============================================================================
import PathView from './PathView';
import { serverFetch } from '@/lib/seo';

export default async function PathPage({ params }: { params: { id: string } }) {
  const [path, offers] = await Promise.all([
    serverFetch<any>('course', `/courses/paths/${encodeURIComponent(params.id)}`),
    serverFetch<any[]>('commerce', '/offers/public'),
  ]);
  return <PathView initial={path ? { path, offers: offers ?? [] } : undefined} />;
}

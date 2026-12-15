import type { Metadata } from 'next';
import { Suspense } from 'react';
import SiteHeader from '@/app/_components/SiteHeader';

// Server layout: its metadata (the header is a client component rendered inside)
export const metadata: Metadata = {
  title: 'Rechercher une formation',
  description: 'Trouvez la formation en ligne qu’il vous faut parmi tous nos cours et parcours certifiants, avec l’aide de notre assistant d’orientation.',
  alternates: { canonical: '/search' },
};

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SiteHeader />
      {/* The page reads the query string (useSearchParams) */}
      <Suspense fallback={null}>{children}</Suspense>
      <footer className="border-t border-gray-200 dark:border-gray-700 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-gray-400">
          Topnet Solutions &copy; {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  );
}

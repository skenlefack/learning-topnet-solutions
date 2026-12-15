import type { Metadata } from 'next';
import SiteHeader from '@/app/_components/SiteHeader';

// Server layout: its metadata (the header is a client component rendered inside)
export const metadata: Metadata = {
  title: 'Tests de niveau informatique et examens blancs de certification',
  description: 'Évaluez gratuitement votre niveau en bureautique, réseaux, cybersécurité, cloud, développement, données et IA, ou préparez votre certification (CompTIA, Cisco, Microsoft, AWS, ISACA…) avec un examen blanc en ligne.',
  alternates: { canonical: '/skills' },
};

export default function SkillsPublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SiteHeader />
      {children}
      <footer className="border-t border-gray-200 dark:border-gray-700 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-gray-400">
          Topnet Solutions &copy; {new Date().getFullYear()} — Plateforme de formation et certification IT
        </div>
      </footer>
    </div>
  );
}

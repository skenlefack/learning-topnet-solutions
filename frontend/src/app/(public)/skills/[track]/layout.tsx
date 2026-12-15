// Level test page: its own title and description, read on the server
import type { Metadata } from 'next';
import { serverFetch, text, describe, SITE_NAME, DEFAULT_IMAGE } from '@/lib/seo';

interface Props { params: { track: string }; children: React.ReactNode }

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const track = await serverFetch<any>('assessment', `/skills/tracks/${encodeURIComponent(params.track)}`);
  if (!track) return { title: 'Test introuvable', robots: { index: false } };
  const name = text(track.name);
  const isCert = track.kind === 'cert';
  const title = isCert ? `Examen blanc ${text(track.short_name) || name}` : `Test de niveau ${name}`;
  const domains = Object.values(track.domains || {}).slice(0, 5).join(', ');
  const description = describe(
    isCert
      ? `Préparez la certification ${name} avec un examen blanc en ligne : score par domaine, indice de préparation et cours conseillés. Domaines : ${domains}.`
      : `Évaluez votre niveau en ${name.toLowerCase()} avec un test en ligne gratuit (version express) : score par domaine, niveau Débutant à Senior et plan de formation personnalisé. ${domains}.`,
  );
  const url = `/skills/${track.code}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title, description, siteName: SITE_NAME, locale: 'fr_FR', images: [{ url: DEFAULT_IMAGE }] },
  };
}

export default function SkillTrackLayout({ children }: Props) {
  return children;
}

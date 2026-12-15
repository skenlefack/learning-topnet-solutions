// Offer page: its own title and description, read on the server
import type { Metadata } from 'next';
import { serverFetch, text, describe, SITE_NAME, DEFAULT_IMAGE } from '@/lib/seo';

interface Props { params: { code: string }; children: React.ReactNode }

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const offer = await serverFetch<any>('commerce', `/offers/public/${encodeURIComponent(params.code)}`);
  if (!offer) return { title: 'Offre introuvable', robots: { index: false } };
  const name = text(offer.name);
  const price = `${Number(offer.price).toLocaleString('fr-FR')} ${offer.currency === 'XAF' ? 'FCFA' : offer.currency}`;
  const description = describe(`${name} : ${price}. ${text(offer.tagline)} ${text(offer.description)} Paiement Mobile Money (MTN, Orange) ou carte.`);
  const url = `/shop/${offer.code}`;
  return {
    title: `${name} : ${price}`,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title: name, description, siteName: SITE_NAME, locale: 'fr_FR', images: [{ url: DEFAULT_IMAGE }] },
  };
}

export default function OfferLayout({ children }: Props) {
  return children;
}

import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import localFont from 'next/font/local';
import { Toaster } from 'react-hot-toast';
import ThemeProvider from './_components/ThemeProvider';
import LocaleSync from './_components/LocaleSync';
import InstallPrompt from './_components/InstallPrompt';
import JsonLd from './_components/JsonLd';
import { SITE_URL, SITE_NAME, DEFAULT_DESCRIPTION, DEFAULT_IMAGE, organizationLd } from '@/lib/seo';
import './globals.css';

// Self-hosted (Noto Sans Arabic, arabic subset, variable 400–700): next/font/google
// fetches at build time and fails in Docker builds with Next 14.2.0's loader
const notoSansArabic = localFont({
  src: './fonts/NotoSansArabic-Variable.woff2',
  weight: '400 700',
  variable: '--font-arabic',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Topnet Solutions Academy : formations informatiques en ligne certifiantes',
    // Each page sets its own title; the brand is appended
    template: '%s | Topnet Solutions Academy',
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'formation en ligne', 'formation informatique', 'cours en ligne', 'e-learning Cameroun', 'formation certifiante',
    'bureautique', 'Excel', 'cybersécurité', 'réseaux', 'cloud', 'développement web', 'data', 'intelligence artificielle',
    'certification informatique', 'test de niveau informatique', 'Douala', 'Yaoundé', 'Afrique', 'Topnet Solutions',
  ],
  authors: [{ name: 'Topnet Solutions', url: 'https://topnet-solutions.com' }],
  creator: 'Topnet Solutions',
  publisher: 'Topnet Solutions',
  category: 'education',
  openGraph: {
    title: 'Topnet Solutions Academy : formations informatiques en ligne certifiantes',
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: 'fr_FR',
    type: 'website',
    images: [{ url: DEFAULT_IMAGE, alt: SITE_NAME }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Topnet Solutions Academy',
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
  },
  // Search Console / Bing Webmaster ownership, set on the server when the accounts exist
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#1B0CB3" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Topnet Academy" />
        {/* The organisation and the site, with its search box (sitelinks search box) */}
        <JsonLd
          data={[
            organizationLd,
            {
              '@type': 'WebSite',
              '@id': `${SITE_URL}/#website`,
              url: SITE_URL,
              name: SITE_NAME,
              description: DEFAULT_DESCRIPTION,
              inLanguage: 'fr',
              publisher: { '@id': `${SITE_URL}/#organization` },
              potentialAction: {
                '@type': 'SearchAction',
                target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
                'query-input': 'required name=search_term_string',
              },
            },
          ]}
        />
      </head>
      <body className={`font-sans antialiased ${notoSansArabic.variable}`}>
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider>
            <LocaleSync />
            {children}
            <InstallPrompt />
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  borderRadius: '0.75rem',
                  fontSize: '0.875rem',
                  fontFamily: 'var(--font-sans)',
                  padding: '0.75rem 1rem',
                },
                success: {
                  iconTheme: { primary: '#1B0CB3', secondary: '#fff' },
                },
                error: {
                  iconTheme: { primary: '#ef4444', secondary: '#fff' },
                },
              }}
            />
          </ThemeProvider>
        </NextIntlClientProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}

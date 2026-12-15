import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

// Public catalogue open to crawlers; personal spaces, checkout and the test environment closed
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/catalog/', '/category/', '/paths/', '/skills', '/shop', '/search', '/verify/'],
        disallow: [
          '/api/', '/admin', '/dashboard', '/learn', '/test/', '/profile', '/courses', '/certificates',
          '/community', '/live', '/resources', '/trainer', '/cart', '/orders', '/wallet', '/sponsor',
          '/login', '/register', '/auth/', '/search?',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}

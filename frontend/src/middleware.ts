// ============================================================================
// Topnet Solutions Academy — Edge Middleware
// Protects all routes except public paths; redirects to /login if no cookie
// ============================================================================
import { NextRequest, NextResponse } from 'next/server';

const AUTH_COOKIE_NAME = 'topnet-token';

const PUBLIC_PATHS = ['/login', '/register', '/auth/callback', '/api/', '/verify', '/catalog', '/category', '/paths', '/skills', '/shop', '/cart', '/orders', '/wallet', '/sponsor', '/test', '/search', '/confidentialite', '/sitemap.xml', '/robots.txt'];

// Category addresses renamed on 2026-12-15 (they came from an earlier project):
// the old ones keep working through a permanent redirect
const RENAMED_CATEGORIES: Record<string, string> = {
  'production-animale': 'support-it',
  'peche-aquaculture': 'administration-systemes-virtualisation',
  'commerce-sps': 'donnees-bi-ia',
  'bien-etre-animal': 'gestion-projet-gouvernance-it',
  'ressources-genetiques': 'reseaux-telecommunications',
  apiculture: 'cloud-devops',
  environnement: 'developpement-mobile',
  'developpement-web': 'developpement-web-full-stack',
  'design-graphique-cr-ation-multim-dia': 'design-graphique-multimedia',
  'ia-g-n-rative-productivit-': 'ia-generative-productivite',
  'maintenance-informatique-lectronique': 'maintenance-informatique-electronique',
  'objets-connect-s-iot-syst-mes-embarqu-s': 'objets-connectes-iot',
  'pr-paration-aux-certifications': 'preparation-certifications',
  'transformation-digitale-marketing-num-rique': 'transformation-digitale-marketing',
};

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/category/')) {
    const renamed = RENAMED_CATEGORIES[decodeURIComponent(pathname.slice('/category/'.length))];
    if (renamed) {
      const url = req.nextUrl.clone();
      url.pathname = `/category/${renamed}`;
      return NextResponse.redirect(url, 301);
    }
  }

  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;

  // Landing page: public for visitors, redirect to /dashboard for authenticated
  if (pathname === '/') {
    if (token) {
      const url = req.nextUrl.clone();
      url.pathname = '/dashboard';
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // Allow public paths
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.searchParams.set('redirect', pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|offline.html|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)'],
};

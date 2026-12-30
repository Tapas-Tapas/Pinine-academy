import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Signed-in and one-off pages: nothing useful for search, and some carry personal data.
      disallow: ['/admin', '/dashboard', '/test/', '/results/', '/checkout', '/orders/', '/api/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

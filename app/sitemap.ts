import type { MetadataRoute } from 'next';
import { serverGet } from '@/lib/serverApi';
import { SITE_URL } from '@/lib/siteUrl';

type Page<T> = { results: T[]; next: string | null };

/** Every item of a paged API list (stops after 10 pages, so a bad reply can't loop). */
async function all<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await serverGet<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}page=${page}&page_size=100`);
    if (!data) break;
    out.push(...data.results);
    if (!data.next) break;
  }
  return out;
}

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed = ['', '/books', '/examinations', '/notices', '/about', '/contact', '/terms', '/privacy'].map((p) => ({
    url: `${SITE_URL}${p}`,
    changeFrequency: p === '' || p === '/notices' ? ('daily' as const) : ('weekly' as const),
    priority: p === '' ? 1 : 0.7,
  }));
  // If the API is down the sitemap still lists the main pages.
  const [books, notices, exams] = await Promise.all([
    all<{ slug: string }>('/books'),
    all<{ id: number }>('/notices'),
    all<{ id: number }>('/exams'),
  ]);
  return [
    ...fixed,
    ...books.filter((b) => b.slug).map((b) => ({ url: `${SITE_URL}/books/${b.slug}`, priority: 0.6 })),
    ...notices.map((n) => ({ url: `${SITE_URL}/notices/${n.id}`, priority: 0.5 })),
    ...exams.map((e) => ({ url: `${SITE_URL}/examinations/${e.id}`, priority: 0.5 })),
  ];
}

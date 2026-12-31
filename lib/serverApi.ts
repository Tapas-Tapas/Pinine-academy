/** Server-side read from the Django API, for page titles and descriptions.
 * Returns null on any failure so a missing title never breaks the page. */
const API_ORIGIN = (process.env.API_ORIGIN || 'http://127.0.0.1:8000').replace(/\/$/, '');

export async function serverGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_ORIGIN}/api/v1${path}`, {
      // On the server this call skips nginx; without the header Django redirects it to https and it fails.
      headers: { 'X-Forwarded-Proto': 'https' },
      next: { revalidate: 300 },
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** First sentence-ish of a text, cut to ~155 chars for a meta description. */
export const clip = (text: string, max = 155) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

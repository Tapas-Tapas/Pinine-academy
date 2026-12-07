/**
 * The `?next=` address after sign-in comes from the URL, so anyone can put anything there.
 * Only a path on this site is allowed ("/dashboard", "/results/4?x=1#top"); anything else
 * (another site, "//evil.com", "/\evil.com", "javascript:…") returns null and the caller
 * falls back to its normal page.
 */
export function safeNext(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null;
  // Browsers treat "\" like "/" and drop tabs/newlines inside URLs, so "/\evil.com" or
  // "/\t/evil.com" would still leave the site. Refuse them outright.
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  const base = 'https://same-site.invalid';
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.origin !== base) return null;
  return url.pathname + url.search + url.hash;
}

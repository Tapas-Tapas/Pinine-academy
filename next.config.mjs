/** @type {import('next').NextConfig} */
const API_ORIGIN = (process.env.API_ORIGIN || 'http://127.0.0.1:8000').replace(/\/$/, '');

// Sent with every page. The API (Django) sets its own; these cover the website itself.
const SECURITY_HEADERS = [
  // No other site may show our pages in a frame (stops clickjacking on orders and tests).
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  // HTTPS only on the live site; on localhost it would just be ignored or get in the way.
  ...(process.env.NODE_ENV === 'production'
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    // Everything except /api/*, whose replies come from Django with their own headers.
    return [{ source: '/((?!api/).*)', headers: SECURITY_HEADERS }];
  },
  // Django sees URLs without a trailing slash; its router accepts both.
  skipTrailingSlashRedirect: true,
  // The browser calls /api/v1/* on this site; Next.js forwards it to Django.
  // Same origin means the HttpOnly refresh cookie works without CORS.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_ORIGIN}/api/v1/:path*` }];
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
    ],
  },
  // Old routes from the previous design.
  async redirects() {
    return [
      { source: '/cart', destination: '/checkout', permanent: false },
      { source: '/profile', destination: '/dashboard/profile', permanent: false },
      { source: '/student', destination: '/dashboard', permanent: false },
      { source: '/student/examinations/:path*', destination: '/dashboard/exams', permanent: false },
      // Order notifications before Dec 2026 linked here.
      { source: '/orders/:id', destination: '/dashboard/orders/:id', permanent: false },
      { source: '/student/orders/:id', destination: '/dashboard/orders/:id', permanent: false },
      { source: '/student/orders', destination: '/dashboard/orders', permanent: false },
      { source: '/student/notices', destination: '/dashboard/notices', permanent: false },
      { source: '/student/books', destination: '/books', permanent: false },
    ];
  },
};

export default nextConfig;

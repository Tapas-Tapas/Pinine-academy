import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { SITE, telHref, whatsappLink } from '@/lib/pinene';

const COLS = [
  {
    title: 'Explore',
    links: [
      { href: '/examinations', label: 'Mock tests & PYQ papers' },
      { href: '/books', label: 'Books' },
      { href: '/notices', label: 'Notices' },
      { href: '/toppers', label: 'Sunday test toppers' },
      { href: '/sign-in', label: 'Student login' },
      { href: '/sign-in?as=admin', label: 'Admin login' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About us' },
      { href: '/contact', label: 'Contact' },
      { href: '/terms#refunds', label: 'Shipping & refunds' },
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/terms', label: 'Terms of use' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-ink pb-20 text-white/70 md:pb-0">
      <div className="container grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <p className="font-display text-lg font-bold text-white">Pinene Academy</p>
          <p className="mt-2 max-w-[260px] text-sm leading-relaxed">{SITE.tagline}</p>
          <a href={whatsappLink('Hi Pinene Academy, I have a question.')} target="_blank" rel="noreferrer" className="btn btn-wa mt-5">
            <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
          </a>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="mb-3 text-sm font-semibold text-white">{c.title}</p>
            <ul className="space-y-2 text-sm">
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <p className="mb-3 text-sm font-semibold text-white">Contact</p>
          <ul className="space-y-2 text-sm">
            <li>
              <a href={telHref(SITE.phone)} className="hover:text-white">{SITE.phone}</a>
            </li>
            <li>
              <a href={`mailto:${SITE.email}`} className="hover:text-white">
                {/* wraps only at the @, never inside a word */}
                {SITE.email.split('@')[0]}
                <wbr />@{SITE.email.split('@')[1]}
              </a>
            </li>
            {SITE.offices.map((o) => (
              <li key={o.label}>
                <span className="block text-white/60">{o.label}</span>
                {o.address}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="container py-5 text-xs">© {new Date().getFullYear()} Pinene Academy. All rights reserved.</p>
      </div>
    </footer>
  );
}

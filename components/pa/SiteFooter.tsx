import Link from 'next/link';
import { SITE, telHref, whatsappLink } from '@/lib/pinene';

const COLUMNS = [
  {
    title: 'Explore',
    links: [
      { href: '/examinations', label: 'Mock tests & PYQ papers' },
      { href: '/books', label: 'Books' },
      { href: '/notices', label: 'Notices' },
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

const WRAP = 'mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px]';
const HEAD = 'mb-3 text-[14px] font-semibold leading-5 text-white';
const LIST = 'text-[14px] leading-5 [&>li:first-child]:pt-0 [&>li]:py-1';

/** Site footer (Home concept 4): navy, four columns, one line of copyright. */
export function SiteFooter() {
  const [user, domain] = SITE.email.split('@');
  return (
    <footer className="mt-9 bg-[#161A47] pb-20 font-inter text-[16px] leading-6 text-white/70 md:pb-0">
      <div className={`${WRAP} grid grid-cols-[minmax(0,1fr)] gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]`}>
        <div>
          <p className="font-logo text-[18px] font-bold leading-7 tracking-[-0.01em] text-white">Pinene Academy</p>
          <p className="mt-2 max-w-[260px] text-[14px] leading-[22.75px]">Publications and mock tests for JEE, NEET and Boards, Classes 9–12.</p>
          <a
            href={whatsappLink('Hi Pinene Academy, I have a question.')}
            target="_blank"
            rel="noopener"
            className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#22A350] px-4 py-2.5 text-[14px] font-semibold leading-5 text-white hover:bg-[#1B8A42]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
            </svg>
            Chat on WhatsApp
          </a>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <p className={HEAD}>{c.title}</p>
            <ul className={LIST}>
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
          <p className={HEAD}>Contact</p>
          <ul className={LIST}>
            <li>
              <a href={telHref(SITE.phone)} className="hover:text-white">
                {SITE.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${SITE.email}`} className="hover:text-white">
                {user}
                <wbr />@{domain}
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
        <p className={`${WRAP} py-5 text-[12px] leading-4`}>© {new Date().getFullYear()} Pinene Academy. All rights reserved.</p>
      </div>
    </footer>
  );
}

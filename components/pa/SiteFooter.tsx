import Link from 'next/link';
import { SITE, telHref, whatsappLink } from '@/lib/pinene';

const COMPANY = [
  { href: '/about', label: 'About us' },
  { href: '/contact', label: 'Contact' },
  { href: '/terms#refunds', label: 'Shipping & refunds' },
  { href: '/privacy', label: 'Privacy policy' },
  { href: '/terms', label: 'Terms of use' },
];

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
    links: COMPANY,
  },
];

const WRAP = 'mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px]';
const HEAD = 'mb-3 text-[14px] font-semibold leading-5 text-white';
const LIST = 'text-[14px] leading-5 [&>li:first-child]:pt-0 [&>li]:py-1';

function ChatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </svg>
  );
}

const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

function PhoneIcon() {
  return (
    <svg {...ICON} className="shrink-0">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg {...ICON} className="shrink-0">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg {...ICON} width={16} height={16} className="shrink-0 text-white/60">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** The barcode on a book's back cover; decoration only. */
const BARS = [3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2];
function Barcode() {
  return (
    <span className="flex h-8 shrink-0 gap-[2px]" aria-hidden="true">
      {BARS.map((w, i) => (
        <span key={i} className="bg-[#161A47]" style={{ width: w }} />
      ))}
    </span>
  );
}

/**
 * Site footer (Home concept 4): navy, four columns, one line of copyright.
 * Phones get a short version styled like a book's back cover: the tab bar already links to
 * tests, books and notices, so it keeps only the ways to reach us and the policy pages.
 */
export function SiteFooter() {
  const [user, domain] = SITE.email.split('@');
  const whatsapp = whatsappLink('Hi Pinene Academy, I have a question.');
  return (
    <footer className="mt-9 bg-[#161A47] pb-20 font-inter text-[16px] leading-6 text-white/70 md:pb-0">
      {/* Phones: styled like the back cover of one of our books. */}
      <div className="md:hidden">
        <div className="grid h-1.5 grid-cols-4" aria-hidden="true">
          <span className="bg-h5-yellow" />
          <span className="bg-h5-green" />
          <span className="bg-h5-red" />
          <span className="bg-h5-blue" />
        </div>
        <div className={`${WRAP} pb-6 pt-7`}>
          <p className="font-head text-[23px] font-bold leading-[1.22] text-white">
            Stuck on a question
            <br />
            about a set?
          </p>
          <p className="mt-1.5 text-[14px] leading-[22px]">Message us on WhatsApp, call or email.</p>
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener"
            className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#22A350] px-4 text-[15px] font-semibold text-white active:bg-[#1B8A42]"
          >
            <ChatIcon />
            Chat on WhatsApp
          </a>
          <ul className="mt-3 border-t border-white/10 text-[15px] text-white">
            <li>
              <a href={telHref(SITE.phone)} className="flex min-h-12 items-center gap-3 border-b border-white/10 active:bg-white/5">
                <PhoneIcon />
                <span className="flex-1">{SITE.phone}</span>
                <Chevron />
              </a>
            </li>
            <li>
              <a href={`mailto:${SITE.email}`} className="flex min-h-12 items-center gap-3 border-b border-white/10 active:bg-white/5">
                <MailIcon />
                <span className="min-w-0 flex-1 truncate text-[14px]">{SITE.email}</span>
                <Chevron />
              </a>
            </li>
          </ul>
          <ul className="mt-3 flex flex-wrap gap-x-[18px] text-[14px]">
            {COMPANY.map((l) => (
              <li key={l.label}>
                <Link href={l.href} className="inline-flex min-h-10 items-center active:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center gap-3 rounded-lg bg-white px-3 py-2.5 text-[#161A47]">
            <Barcode />
            <p className="text-[12px] leading-[1.4]">
              <span className="font-bold">Pinene Academy</span> · {SITE.offices.map((o) => o.city).join(' · ')}
              <br />© {new Date().getFullYear()} All rights reserved
            </p>
          </div>
        </div>
      </div>

      {/* Tablets and computers */}
      <div className={`${WRAP} hidden gap-10 py-14 md:grid md:grid-cols-[1.4fr_1fr_1fr_1fr]`}>
        <div>
          <p className="font-logo text-[18px] font-bold uppercase leading-7 tracking-[0.02em] text-white">Pinene Academy</p>
          <p className="mt-2 max-w-[260px] text-[14px] leading-[22.75px]">Building Bright Futures through Board, Foundation, IIT-JEE &amp; NEET Excellence (Classes 9–12).</p>
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener"
            className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#22A350] px-4 py-2.5 text-[14px] font-semibold leading-5 text-white hover:bg-[#1B8A42]"
          >
            <ChatIcon />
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
      <div className="hidden border-t border-white/10 md:block">
        <p className={`${WRAP} py-5 text-[12px] leading-4`}>© {new Date().getFullYear()} Pinene Academy. All rights reserved.</p>
      </div>
    </footer>
  );
}

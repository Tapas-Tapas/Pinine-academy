'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShoppingCart } from 'lucide-react';
import { SiteMenu } from './SiteMenu';
import { useSignOutConfirm } from './SignOutConfirm';
import { useAuth } from '@/lib/AuthContext';
import { useCart } from '@/lib/CartContext';
import { cn } from '@/lib/utils';

export function initials(name?: string) {
  if (!name) return 'P';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'P';
}

export function displayName(user: any) {
  if (!user) return '';
  return user.full_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || user.email;
}

export function isAdminUser(user: any) {
  return !!user && user.role === 'admin';
}

export function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}

/*
 * Home concept 4 header. Phone up to 600 px, tablet 601–1360 px (menu button), full menu from 1361 px.
 * The full row (logo, six links, cart, account, green button) needs about 1,300 px, so below 1361 px it
 * moves into the menu instead of running off the screen. Where space is tight the account link shows
 * only its icon (ICON_ONLY) and the green button hides below 768 px; both stay in the menu.
 */
const ICON_ONLY = 'max-[1023px]:w-[46px] max-[1023px]:justify-center max-[1023px]:px-0 min-[1361px]:max-[1439px]:w-[46px] min-[1361px]:max-[1439px]:justify-center min-[1361px]:max-[1439px]:px-0';
const LABEL = 'max-[1023px]:hidden min-[1361px]:max-[1439px]:hidden';
type Item = { label: string; href: string; menu?: { label: string; href: string }[] };
const NAV: Item[] = [
  { label: 'Home', href: '/' },
  {
    label: 'Mock Tests',
    href: '/examinations',
    menu: [
      { label: 'Live tests', href: '/examinations' },
      { label: 'Previous-year papers', href: '/examinations?tab=pyq' },
      { label: 'Practice sets', href: '/examinations?tab=practice' },
    ],
  },
  {
    label: 'Books',
    href: '/books',
    menu: [
      { label: 'JEE and NEET', href: '/books?cls=11#pick' },
      { label: 'Class 9–10', href: '/books?cls=9#pick' },
      { label: 'Class 11–12 Boards', href: '/books?cls=12#pick' },
    ],
  },
  { label: 'Notices', href: '/notices' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

const NV = 'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-[13px] text-[16.5px] font-semibold text-h5-text transition-colors duration-200 hover:bg-[#E6EFFF]';

function HeaderLogo() {
  return (
    <Link href="/" className="group flex shrink-0 origin-left items-center transition-transform duration-300 ease-out min-[601px]:group-data-[scrolled]/h:-translate-y-[11px] min-[601px]:group-data-[scrolled]/h:scale-[.8] gap-2 min-[601px]:mt-5 min-[601px]:gap-3" aria-label="Pinene Academy home">
      <Image src="/brand/pinene-mark.png" alt="" width={208} height={213} priority className="h-[62px] w-[62px] object-contain transition-transform duration-500 ease-out group-hover:-rotate-[8deg] group-hover:scale-105 min-[601px]:h-[104px] min-[601px]:w-[104px]" />
      <span className="font-logo text-[22px] font-extrabold leading-[0.96] text-h5-navy min-[601px]:text-[35px]">
        PINENE
        <b className="block font-extrabold text-h5-green">ACADEMY</b>
        <span className="mt-0.5 block font-script text-[15px] font-normal leading-[1.1] min-[601px]:mt-[5px] min-[601px]:text-[21px]">A Sure Success</span>
      </span>
    </Link>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn('transition-transform duration-200', open && 'rotate-180')}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Desktop links; Mock Tests and Books open a small menu. */
function MainNav({ pathname }: { pathname: string | null }) {
  const [open, setOpen] = useState('');
  const ref = useRef<HTMLElement>(null);
  // Mouse users open a menu by pointing at it; a click straight after that must not close it again.
  const hoverAt = useRef(0);
  const hover = (label: string) => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    hoverAt.current = Date.now();
    setOpen(label);
  };
  useEffect(() => setOpen(''), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen('');
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <nav ref={ref} aria-label="Main" className="ml-[26px] hidden min-[1361px]:block" onKeyDown={(e) => e.key === 'Escape' && setOpen('')}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen('')}
    >
      <ul className="flex gap-0.5">
        {NAV.map((l) => {
          const on = isActive(pathname, l.href);
          return (
            <li
              key={l.label}
              className="relative"
              onMouseEnter={l.menu ? () => hover(l.label) : undefined}
              onMouseLeave={l.menu ? () => window.matchMedia('(hover: hover)').matches && setOpen('') : undefined}
            >
              {l.menu ? (
                <>
                  <button
                    type="button"
                    className={cn(NV, open === l.label && 'bg-[#E6EFFF]', on && 'bg-h5-navy text-white hover:bg-h5-navy')}
                    aria-expanded={open === l.label}
                    onClick={() => setOpen(open === l.label && Date.now() - hoverAt.current > 400 ? '' : l.label)}
                  >
                    {l.label}
                    <Chevron open={open === l.label} />
                  </button>
                  {open === l.label && (
                    // pt-2 keeps the 8 px gap inside the hover area, so the menu stays open on the way down to it.
                    <div className="absolute left-0 top-full z-50 pt-2">
                      <div className="pa-menu w-[230px] origin-top-left rounded-[14px] bg-white p-2 shadow-[0_20px_40px_-10px_rgba(11,27,90,.45)] duration-200 animate-in fade-in-0 zoom-in-95 slide-in-from-top-2">
                      {l.menu.map((m) => (
                        <Link key={m.label} href={m.href} className="flex min-h-11 items-center rounded-[9px] px-3 font-semibold text-h5-text transition-[background-color,padding] duration-200 hover:bg-[#E6EFFF] hover:pl-4">
                          {m.label}
                        </Link>
                      ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <Link href={l.href} aria-current={on ? 'page' : undefined} className={cn(NV, on && 'bg-h5-navy text-white hover:bg-h5-navy')}>
                  {l.href === '/' && (
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="currentColor" d="M12 2 1 12h3v9h6v-6h4v6h6v-9h3z" />
                    </svg>
                  )}
                  {l.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();
  const { ask: askSignOut, dialog: signOutDialog } = useSignOutConfirm(async () => {
    await logout();
    router.push('/');
  });
  const admin = isAdminUser(user);
  const dashHref = admin ? '/admin' : '/dashboard';

  // Once the page moves, the header (sticky) drops the curve, tucks the logo in and shows a shadow and a yellow edge.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      data-scrolled={scrolled || undefined}
      className="group/h sticky top-0 z-40 bg-white font-tight transition-shadow duration-300 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-h5-yellow after:opacity-0 after:transition-opacity after:duration-300 after:content-[''] data-[scrolled]:shadow-[0_10px_24px_-14px_rgba(11,27,90,.45)] data-[scrolled]:after:opacity-100"
    >
      {/* The white curve under the logo with its yellow edge, over the top of the page; it fades once the page scrolls */}
      <svg className="pointer-events-none absolute left-0 top-0 -z-10 hidden h-[138px] w-[470px] transition-opacity duration-300 group-data-[scrolled]/h:opacity-0 min-[601px]:block" viewBox="0 0 470 138" aria-hidden="true">
        <path fill="#fff" d="M0 0h470v100h-10c-60 0-50 34-110 34H0z" />
        <path fill="none" stroke="#FFC61A" strokeWidth="3" d="M0 134h350c60 0 50-34 118-34" />
      </svg>
      <div className="mx-auto flex h-[78px] max-w-[1440px] items-center gap-1.5 px-4 min-[601px]:h-[100px] min-[601px]:gap-5 min-[601px]:px-[26px] min-[1241px]:px-[34px]">
        <HeaderLogo />
        <MainNav pathname={pathname} />
        <div className="ml-auto flex items-center min-[601px]:gap-3.5">
          {itemCount > 0 && (
            <Link href="/checkout" className="relative grid h-11 w-11 place-items-center rounded-[10px] text-h5-navy hover:bg-[#E6EFFF]" aria-label={`Your order, ${itemCount} ${itemCount === 1 ? 'set' : 'sets'}`}>
              <ShoppingCart className="h-6 w-6" aria-hidden />
              <span key={itemCount} className="pa-badge absolute right-0 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-h5-green px-1 text-[11px] font-bold text-white">{itemCount}</span>
            </Link>
          )}
          {isAuthenticated ? (
            <Link href={dashHref} className={cn(NV, ICON_ONLY)} aria-label={admin ? 'Admin panel' : 'My dashboard'}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-h5-navy text-[13px] font-bold text-white">{initials(displayName(user))}</span>
              <span className={LABEL}>{admin ? 'Admin panel' : 'My dashboard'}</span>
            </Link>
          ) : (
            <Link href="/sign-in" className={cn(NV, ICON_ONLY)} aria-label="Sign in">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10M2 22c0-5 4-8 10-8s10 3 10 8z" />
              </svg>
              <span className={LABEL}>Sign In</span>
            </Link>
          )}
          <Link href="/examinations" className="h5-btn h5-btn-green shrink-0 gap-[9px] max-[767px]:hidden">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C6 8 7 2 10 3c2 .7 2 5 2 5s0-4.3 2-5c3-1 4 5-2 5" />
            </svg>
            Take a Free Test
          </Link>
          <div className="min-[1361px]:hidden">
            <SiteMenu
              isActive={(href) => isActive(pathname, href)}
              account={isAuthenticated ? { href: dashHref, label: admin ? 'Admin panel' : 'My dashboard' } : { href: '/sign-in', label: 'Sign in or create account' }}
              accountLinks={
                !isAuthenticated
                  ? undefined
                  : admin
                    ? [{ href: '/admin', label: 'Admin panel' }]
                    : [
                        { href: '/dashboard', label: 'My dashboard' },
                        { href: '/dashboard/orders', label: 'My orders' },
                        { href: '/dashboard/profile', label: 'Profile' },
                      ]
              }
              onSignOut={isAuthenticated ? askSignOut : undefined}
            />
          </div>
        </div>
      </div>
      {signOutDialog}
    </header>
  );
}

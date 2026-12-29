'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  ExternalLink,
  FileQuestion,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Package,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { Spinner } from '@/components/pa/Section';
import { useSignOutConfirm } from '@/components/pa/SignOutConfirm';
import { isAdminUser } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

type Counts = Partial<Record<'orders' | 'messages' | 'results' | 'activity', number>>;
type Icon = React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const NAV: { href: string; label: string; icon: Icon; count?: keyof Counts }[] = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/examinations', label: 'Examinations', icon: ClipboardList },
  { href: '/admin/question-bank', label: 'Questions', icon: FileQuestion },
  { href: '/admin/results', label: 'Results', icon: BarChart3, count: 'results' },
  { href: '/admin/notices', label: 'Notices', icon: Bell },
  { href: '/admin/books', label: 'Books', icon: BookOpen },
  { href: '/admin/orders', label: 'Orders', icon: Package, count: 'orders' },
  { href: '/admin/students', label: 'Students', icon: Users },
  { href: '/admin/messages', label: 'Messages', icon: Mail, count: 'messages' },
  { href: '/admin/notifications', label: 'Activity log', icon: Activity, count: 'activity' },
  { href: '/admin/team', label: 'About page team', icon: UsersRound },
];

/** The phone bar keeps the five places an admin opens most. */
const BAR: { href: string; label: string; icon: Icon }[] = [
  { href: '/admin', label: 'Home', icon: LayoutDashboard },
  { href: '/admin/examinations', label: 'Exams', icon: ClipboardList },
  { href: '/admin/orders', label: 'Orders', icon: Package },
  { href: '/admin/students', label: 'Students', icon: Users },
  { href: '/admin/messages', label: 'Messages', icon: Mail },
];

function AdminLogo({ size }: { size: number }) {
  return (
    <Link href="/" aria-label="Pinene Academy home" className="flex items-center gap-[9px]">
      <Image src="/brand/pinene-mark.png" alt="" width={size} height={size} className="rounded-full bg-white p-1" style={{ width: size, height: size }} />
      <span className="font-logo text-[19px] font-extrabold leading-none text-white xl:text-[20px]">
        PINENE <b className="block text-[#7FE05C]">ADMIN</b>
      </span>
    </Link>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoadingAuth, logout } = useAuth();
  const [counts, setCounts] = useState<Counts>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const admin = isAdminUser(user);
  const { ask: askSignOut, dialog: signOutDialog } = useSignOutConfirm(async () => {
    await logout();
    router.push('/');
  });

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!isAuthenticated) router.replace(`/sign-in?next=${encodeURIComponent(pathname || '/admin')}`);
    else if (!admin) router.replace('/dashboard');
  }, [isLoadingAuth, isAuthenticated, admin, pathname, router]);

  useEffect(() => {
    if (!admin) return;
    apiClient
      .get('/admin/dashboard')
      .then(({ data: d }) => setCounts({ orders: d.orders_pending, messages: d.contact_unhandled, results: d.results_waiting, activity: d.emails_failed }))
      .catch(() => {});
  }, [admin, pathname]);

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Name each browser tab after its admin page, so several open tabs can be told apart.
  useEffect(() => {
    const page = [...NAV].sort((a, b) => b.href.length - a.href.length).find((x) => (x.href === '/admin' ? pathname === x.href : pathname?.startsWith(x.href)));
    const sub = /\/(create|new)$/.test(pathname || '') ? 'New ' : /\/edit$/.test(pathname || '') ? 'Edit ' : '';
    document.title = `${page ? (sub ? sub + page.label.toLowerCase().replace(/s$/, '') : page.label) : 'Admin'} · Pinene Admin`;
  }, [pathname]);

  if (isLoadingAuth || !admin)
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner />
      </div>
    );

  const isOn = (href: string) => (href === '/admin' ? pathname === href : pathname?.startsWith(href));
  const badge = (n?: number) => (n ? <em className="num ml-auto rounded-full bg-[#D90A0A] px-[9px] py-px text-[13.5px] font-bold not-italic text-white">{n}</em> : null);

  /** One list for the sidebar (dark) and the tablet/phone menu (white). */
  const links = (dark: boolean) => (
    <>
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={isOn(n.href) ? 'page' : undefined}
          className={cn(
            'flex min-h-12 items-center gap-3 font-semibold',
            dark ? 'rounded-[11px] px-3 text-white hover:bg-white/[.12] aria-[current=page]:bg-h5-yellow aria-[current=page]:text-h5-text' : 'border-b border-[#EDF1FB] text-[17px] aria-[current=page]:text-[#0A3FB0]',
          )}
        >
          <n.icon className="h-5 w-5 shrink-0" aria-hidden />
          {n.label}
          {n.count && badge(counts[n.count])}
        </Link>
      ))}
      <Link
        href="/"
        className={cn('flex min-h-12 items-center gap-3 font-semibold', dark ? 'mt-[18px] border-t border-white/30 px-3 pt-3 text-white hover:bg-white/[.12]' : 'border-b border-[#EDF1FB] text-[17px]')}
      >
        <ExternalLink className="h-5 w-5 shrink-0" aria-hidden /> View website
      </Link>
      <button
        type="button"
        onClick={askSignOut}
        className={cn('flex min-h-12 w-full items-center gap-3 text-left font-semibold', dark ? 'rounded-[11px] px-3 text-white hover:bg-white/[.12]' : 'text-[17px] text-[#9E0808]')}
      >
        <LogOut className="h-5 w-5 shrink-0" aria-hidden /> Sign out
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F3F6FD] font-tight text-h5-text xl:grid xl:grid-cols-[250px_minmax(0,1fr)]">
      <a href="#admin-main" className="sr-only z-50 rounded bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-screen flex-col px-3.5 py-[18px] text-white xl:flex" style={{ background: 'linear-gradient(180deg,#0A1652,#0B1F6B)' }}>
        <div className="mb-[18px] px-1">
          <AdminLogo size={52} />
        </div>
        {/* The list scrolls on short screens, so Sign out at the end is always reachable. */}
        <nav aria-label="Admin" className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
          {links(true)}
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-40 xl:hidden">
          <div className="flex items-center bg-h5-navy px-4 py-2.5 md:px-[26px]">
            <AdminLogo size={48} />
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-controls="admin-menu"
              aria-label={menuOpen ? 'Close menu' : 'Menu'}
              className="ml-auto grid h-12 w-12 place-items-center rounded-xl text-white hover:bg-white/10"
            >
              {menuOpen ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
            </button>
          </div>
          {menuOpen && (
            <nav id="admin-menu" aria-label="Admin menu" className="max-h-[calc(100vh-68px)] overflow-y-auto border-t border-[#DDE5F8] bg-white px-4 pb-3 pt-1.5 shadow-[0_16px_30px_-18px_rgba(11,27,90,.6)] md:px-[26px]">
              {links(false)}
            </nav>
          )}
        </header>

        <main id="admin-main" className="flex flex-col gap-[18px] px-4 pb-28 pt-5 md:gap-[22px] md:px-[26px] md:pb-10 md:pt-6 xl:px-[30px] xl:pt-[26px]">
          {children}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-[#D5DEF5] bg-white px-1 pb-[max(14px,env(safe-area-inset-bottom))] pt-1.5 md:hidden" aria-label="Quick menu">
        {BAR.map((t) => {
          const on = isOn(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-[50px] w-[68px] flex-col items-center justify-center gap-0.5 text-[12.5px] font-semibold', on ? 'text-h5-navy' : 'text-[#3B4675]')}>
              <span className={cn('grid h-7 w-[52px] place-items-center rounded-full', on && 'bg-h5-navy text-white')}>
                <t.icon className="h-5 w-5" aria-hidden />
              </span>
              {t.label}
            </Link>
          );
        })}
      </nav>
      {signOutDialog}
    </div>
  );
}

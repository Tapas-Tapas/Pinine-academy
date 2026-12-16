'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, Bell, ClipboardList, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { LogoMark } from '@/components/pa/Logo';
import { Spinner } from '@/components/pa/Section';
import { isAdminUser } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

type Counts = Partial<Record<'students' | 'exams' | 'results' | 'orders' | 'messages' | 'activity', string>>;

const NAV: { href: string; label: string; count?: keyof Counts }[] = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/students', label: 'Students', count: 'students' },
  { href: '/admin/examinations', label: 'Examinations', count: 'exams' },
  { href: '/admin/question-bank', label: 'Questions' },
  { href: '/admin/results', label: 'Results', count: 'results' },
  { href: '/admin/notices', label: 'Notices' },
  { href: '/admin/books', label: 'Books' },
  { href: '/admin/orders', label: 'Orders', count: 'orders' },
  { href: '/admin/messages', label: 'Messages', count: 'messages' },
  { href: '/admin/notifications', label: 'Email & activity', count: 'activity' },
  { href: '/admin/toppers', label: 'Weekly toppers' },
  { href: '/admin/home-numbers', label: 'Home page numbers' },
  { href: '/admin/team', label: 'About page team' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoadingAuth, logout } = useAuth();
  const [counts, setCounts] = useState<Counts>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const admin = isAdminUser(user);

  useEffect(() => {
    if (isLoadingAuth) return;
    if (!isAuthenticated) router.replace(`/sign-in?next=${encodeURIComponent(pathname || '/admin')}`);
    else if (!admin) router.replace('/dashboard');
  }, [isLoadingAuth, isAuthenticated, admin, pathname, router]);

  useEffect(() => {
    if (!admin) return;
    apiClient
      .get('/admin/dashboard')
      .then(({ data: d }) => {
        const n = (v: number) => (v ? v.toLocaleString('en-IN') : undefined);
        setCounts({
          students: n(d.students),
          exams: n(d.exams),
          results: d.results_waiting ? `${d.results_waiting} to publish` : undefined,
          orders: d.orders_pending ? `${d.orders_pending} new` : undefined,
          messages: d.contact_unhandled ? `${d.contact_unhandled} new` : undefined,
          activity: d.emails_failed ? `${d.emails_failed} failed` : undefined,
        });
      })
      .catch(() => {});
  }, [admin, pathname]);

  useEffect(() => setMoreOpen(false), [pathname]);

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

  const navList = (
    <nav className="space-y-0.5" aria-label="Admin">
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={isOn(n.href) ? 'page' : undefined}
          className={cn('flex items-center justify-between rounded-lg px-3 py-2.5 text-[14px] text-ink/80 hover:bg-paper', isOn(n.href) && 'bg-teal-soft font-semibold text-teal')}
        >
          {n.label}
          {n.count && counts[n.count] && <span className="num text-[12px] text-slate">{counts[n.count]}</span>}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-paper md:grid md:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-white p-4 md:flex">
        <Link href="/admin" className="flex items-center gap-2.5 px-1">
          <LogoMark className="h-10 w-10" />
          <span>
            <span className="block font-display text-[15px] font-bold leading-tight">Pinene Admin</span>
            <span className="text-[12px] text-slate">Control panel</span>
          </span>
        </Link>
        <div className="mt-6">{navList}</div>
        <div className="mt-auto space-y-1">
          <Link href="/" className="block rounded-lg px-3 py-2 text-[13px] text-slate hover:text-ink">
            View website
          </Link>
          <button
            onClick={async () => {
              await logout();
              router.push('/');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-slate hover:text-ink"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </aside>

      <div className="min-w-0 pb-24 md:pb-10">
        <header className="flex items-center justify-between border-b border-line bg-white px-4 py-3 md:hidden">
          <Link href="/admin" className="flex items-center gap-2 font-display font-bold">
            <LogoMark className="h-8 w-8" /> Pinene Admin
          </Link>
          <Link href="/" className="text-[13px] font-semibold text-teal">
            View site
          </Link>
        </header>
        {children}
      </div>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Admin">
        {[
          { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
          { href: '/admin/examinations', label: 'Exams', icon: ClipboardList },
          { href: '/admin/books', label: 'Books', icon: BookOpen },
          { href: '/admin/notices', label: 'Notices', icon: Bell },
        ].map((t) => (
          <Link key={t.href} href={t.href} className={cn('flex flex-col items-center gap-0.5 py-2 text-[10.5px]', isOn(t.href) ? 'text-teal' : 'text-slate')}>
            <t.icon className="h-5 w-5" />
            {t.label}
          </Link>
        ))}
        <button onClick={() => setMoreOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[10.5px] text-slate">
          <Menu className="h-5 w-5" /> More
        </button>
      </nav>
      {moreOpen && (
        <div className="fixed inset-0 z-50 bg-ink/40 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex justify-end">
              <button onClick={() => setMoreOpen(false)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg bg-paper">
                <X className="h-4 w-4" />
              </button>
            </div>
            {navList}
          </div>
        </div>
      )}
    </div>
  );
}

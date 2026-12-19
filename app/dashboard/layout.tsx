'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { Logo } from '@/components/pa/Logo';
import { MobileTabBar } from '@/components/pa/MobileTabBar';
import { Spinner } from '@/components/pa/Section';
import { initials, displayName } from '@/components/pa/SiteHeader';
import { useNotices } from '@/lib/data';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/exams', label: 'My exams' },
  { href: '/dashboard/results', label: 'Results & history' },
  { href: '/dashboard/orders', label: 'Book orders' },
  { href: '/dashboard/notices', label: 'Notices', badge: true },
  { href: '/dashboard/profile', label: 'Profile' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoadingAuth, logout } = useAuth();
  const { items: notices } = useNotices();
  const recent = notices.filter((n) => Date.now() - +new Date(n.publish_date) < 7 * 864e5).length;

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) router.replace(`/sign-in?next=${encodeURIComponent(pathname || '/dashboard')}`);
  }, [isLoadingAuth, isAuthenticated, pathname, router]);

  if (isLoadingAuth || !isAuthenticated)
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner />
      </div>
    );

  const doLogout = () => {
    logout();
    router.push('/');
  };

  return (
    <div className="min-h-screen md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col bg-ink p-4 text-white md:flex">
        <Logo onDark className="px-2 py-1" />
        <nav className="mt-7 space-y-1" aria-label="Dashboard">
          {NAV.map((n) => {
            const active = n.href === '/dashboard' ? pathname === n.href : pathname?.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                className={cn('flex items-center justify-between rounded-lg px-3 py-2.5 text-[14px] text-white/70 hover:bg-white/5 hover:text-white', active && 'bg-white/10 font-semibold text-white')}
              >
                {n.label}
                {n.badge && recent > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-live px-1.5 text-[11px] font-bold text-white">{recent}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-1">
          <Link href="/" className="block rounded-lg px-3 py-2 text-[13px] text-white/60 hover:text-white">
            Back to website
          </Link>
          <button onClick={doLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[14px] text-white/70 hover:bg-white/5 hover:text-white">
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </aside>

      <div className="min-w-0 pb-24 md:pb-10">
        {/* Mobile top */}
        <header className="flex items-center gap-3 bg-ink px-4 py-3 text-white md:hidden">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-sm font-bold">{initials(displayName(user))}</span>
          <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto text-[13px]" aria-label="Dashboard">
            {NAV.map((n) => {
              const active = n.href === '/dashboard' ? pathname === n.href : pathname?.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} className={cn('shrink-0 rounded-full px-3 py-1.5 text-white/70', active && 'bg-white/15 font-semibold text-white')}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          {/* The sidebar (with Log out) is hidden on phones, so offer it here too. */}
          <button onClick={doLogout} aria-label="Log out" title="Log out" className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
            <LogOut className="h-5 w-5" aria-hidden />
          </button>
        </header>
        {children}
      </div>
      <MobileTabBar />
    </div>
  );
}

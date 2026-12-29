'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Bell, ClipboardList, Home, User } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/utils';
import { isActive, isAdminUser } from './SiteHeader';

export function MobileTabBar() {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const profileHref = !isAuthenticated ? '/sign-in' : isAdminUser(user) ? '/admin' : '/dashboard';

  const tabs = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/examinations', label: 'Tests', icon: ClipboardList },
    { href: '/books', label: 'Books', icon: BookOpen },
    { href: '/notices', label: 'Notices', icon: Bell },
    { href: profileHref, label: 'Profile', icon: User, match: ['/dashboard', '/profile', '/sign-in', '/sign-up', '/student'] },
  ];

  return (
    <nav
      aria-label="Bottom"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#D5DEF5] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map((t) => {
          const active = t.match ? t.match.some((m) => pathname?.startsWith(m)) : isActive(pathname, t.href);
          return (
            <li key={t.label}>
              <Link
                href={t.href}
                aria-current={active ? 'page' : undefined}
                className={cn('flex min-h-[54px] flex-col items-center justify-center gap-0.5 py-1.5 font-tight text-[12.5px] font-semibold transition-colors active:scale-95', active ? 'text-h5-navy' : 'text-[#3B4675]')}
              >
                {/* The current page sits in a navy pill, as in the design */}
                <span className={cn('grid h-7 w-[52px] place-items-center rounded-full transition-[background-color,color,transform] duration-300', active && 'pa-badge bg-h5-navy text-white')}>
                  <t.icon className="h-[21px] w-[21px]" strokeWidth={2.2} />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

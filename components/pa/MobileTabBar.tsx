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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map((t) => {
          const active = t.match ? t.match.some((m) => pathname?.startsWith(m)) : isActive(pathname, t.href);
          return (
            <li key={t.label}>
              <Link
                href={t.href}
                aria-current={active ? 'page' : undefined}
                className={cn('flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium', active ? 'text-teal' : 'text-slate')}
              >
                <t.icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.8} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

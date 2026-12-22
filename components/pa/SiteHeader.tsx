'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShoppingCart } from 'lucide-react';
import { Logo } from './Logo';
import { SiteMenu } from './SiteMenu';
import { PUBLIC_NAV } from '@/lib/pinene';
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

export function SiteHeader() {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const { itemCount } = useCart();
  const name = displayName(user);
  const dashHref = isAdminUser(user) ? '/admin' : '/dashboard';
  const menu = (
    <SiteMenu
      isActive={(href) => isActive(pathname, href)}
      account={isAuthenticated ? { href: dashHref, label: isAdminUser(user) ? 'Admin panel' : 'My dashboard' } : { href: '/sign-in', label: 'Sign in or create account' }}
    />
  );
  const cart = (
    <Link
      href="/checkout"
      className="relative grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-paper"
      aria-label={`Your order, ${itemCount} ${itemCount === 1 ? 'book' : 'books'}`}
    >
      <ShoppingCart className="h-5 w-5" />
      {itemCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-teal px-1 text-[10px] font-bold text-white">
          {itemCount}
        </span>
      )}
    </Link>
  );
  const actions = (
    <>
      {cart}
      {isAuthenticated ? (
        <Link href={dashHref} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-sm font-semibold hover:bg-paper">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-teal-soft text-[12px] font-bold text-teal">
            {initials(name)}
          </span>
          {isAdminUser(user) ? 'Admin panel' : 'My dashboard'}
        </Link>
      ) : (
        <>
          <Link href="/sign-in" className="px-2 text-sm font-semibold text-ink hover:text-teal">
            Sign in
          </Link>
          <Link href="/examinations" className="btn btn-teal">
            Take a free test
          </Link>
        </>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      {/* Desktop */}
      <div className="container hidden h-16 items-center gap-8 lg:flex">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1">
          {PUBLIC_NAV.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(pathname, l.href) ? 'page' : undefined}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-[14px] text-slate transition-colors hover:text-ink',
                isActive(pathname, l.href) && 'font-semibold text-ink'
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">{actions}</div>
      </div>

      {/* Tablet: the same actions, with the menu instead of the links */}
      <div className="container hidden h-16 items-center gap-4 md:flex lg:hidden">
        <Logo />
        <div className="ml-auto flex items-center gap-3">
          {actions}
          {menu}
        </div>
      </div>

      {/* Mobile */}
      <div className="flex h-14 items-center gap-2 px-4 md:hidden">
        <Logo />
        <div className="ml-auto flex items-center gap-1">
          {cart}
          {menu}
        </div>
      </div>
    </header>
  );
}

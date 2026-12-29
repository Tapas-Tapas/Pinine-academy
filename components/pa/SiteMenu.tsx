'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { LogOut, Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import { PUBLIC_NAV } from '@/lib/pinene';
import { cn } from '@/lib/utils';

/** The ☰ menu for phones and tablets: a panel from the right with the main links. */
export function SiteMenu({
  isActive,
  account,
  accountLinks,
  onSignOut,
}: {
  isActive: (href: string) => boolean;
  account: { href: string; label: string };
  /** Shown above the site links when someone is signed in (My dashboard, My orders, Profile). */
  accountLinks?: { href: string; label: string }[];
  /** Adds a Sign out button at the bottom. It should ask before signing out. */
  onSignOut?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="grid h-12 w-12 place-items-center rounded-[10px] text-h5-navy hover:bg-[#E6EFFF]" aria-label="Menu">
        <Menu className="h-7 w-7" strokeWidth={2.6} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-h5-navy/45 backdrop-blur-[2px] duration-300 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-[min(85vw,360px)] flex-col bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-pop duration-300 ease-out focus:outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right">
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <div className="flex items-center justify-between gap-3">
            <Logo />
            <Dialog.Close className="grid h-9 w-9 place-items-center rounded-lg bg-h5-soft text-h5-text hover:bg-h5-ice" aria-label="Close menu">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          {accountLinks?.length ? (
            <nav aria-label="My account" className="pa-menu mt-6 flex flex-col gap-1 border-b border-h5-edge pb-3">
              {accountLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  aria-current={pathname === l.href ? 'page' : undefined}
                  className={cn('rounded-xl px-3.5 py-3 text-[16px] font-semibold text-h5-text transition-colors hover:bg-h5-soft', pathname === l.href && 'bg-h5-green-soft text-h5-green hover:bg-h5-green-soft')}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          ) : null}
          <nav aria-label="Main" className={cn('pa-menu flex flex-col gap-1', accountLinks?.length ? 'mt-3' : 'mt-6')}>
            {PUBLIC_NAV.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(l.href) ? 'page' : undefined}
                className={cn(
                  'rounded-xl px-3.5 py-3 text-[16px] text-h5-text transition-colors hover:bg-h5-soft',
                  isActive(l.href) && 'bg-h5-green-soft font-semibold text-h5-green hover:bg-h5-green-soft'
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          {onSignOut ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="h5-btn h5-btn-line h5-btn-lg mt-auto w-full"
            >
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          ) : (
            <Link href={account.href} onClick={() => setOpen(false)} className="h5-btn h5-btn-green h5-btn-lg mt-auto w-full">
              {account.label}
            </Link>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

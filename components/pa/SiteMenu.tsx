'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import { PUBLIC_NAV } from '@/lib/pinene';
import { cn } from '@/lib/utils';

/** The ☰ menu for phones and tablets: a panel from the right with the main links. */
export function SiteMenu({
  isActive,
  account,
}: {
  isActive: (href: string) => boolean;
  account: { href: string; label: string };
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-paper" aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-[min(85vw,360px)] flex-col bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-pop focus:outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right">
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <div className="flex items-center justify-between gap-3">
            <Logo />
            <Dialog.Close className="grid h-9 w-9 place-items-center rounded-lg bg-paper text-ink hover:bg-paper-2" aria-label="Close menu">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <nav aria-label="Main" className="mt-6 flex flex-col gap-1">
            {PUBLIC_NAV.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(l.href) ? 'page' : undefined}
                className={cn(
                  'rounded-xl px-3.5 py-3 text-[15px] text-ink hover:bg-paper',
                  isActive(l.href) && 'bg-teal-soft font-semibold text-teal hover:bg-teal-soft'
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <Link href={account.href} onClick={() => setOpen(false)} className="btn btn-teal btn-lg mt-auto w-full">
            {account.label}
          </Link>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

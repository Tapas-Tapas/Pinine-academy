'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Modal({
  open,
  onOpenChange,
  eyebrow,
  title,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  eyebrow?: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-h5-navy/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          className={cn(
            'fixed z-50 w-full bg-white p-6 shadow-pop focus:outline-none',
            'inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-3xl data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-10',
            'md:inset-auto md:left-1/2 md:top-1/2 md:max-w-[440px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl md:data-[state=open]:zoom-in-95 md:data-[state=open]:slide-in-from-bottom-0',
            className
          )}
        >
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-h5-edge md:hidden" />
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              {eyebrow && <p className="text-[14px] font-semibold text-h5-green">{eyebrow}</p>}
              <Dialog.Title className="font-head text-xl font-bold">{title}</Dialog.Title>
            </div>
            <Dialog.Close className="grid h-9 w-9 place-items-center rounded-lg bg-h5-soft text-h5-text hover:bg-h5-ice" aria-label="Close">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

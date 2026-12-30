'use client';

import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A question diagram that opens full screen when tapped. In the big view, tapping the picture
 * (or the zoom button) doubles it, and it can then be scrolled to read small labels. */
export function ZoomImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const toggle = () => setZoomed((z) => !z);

  return (
    <Dialog.Root open={open} onOpenChange={(o) => (setOpen(o), setZoomed(false))}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="group relative block max-w-full cursor-zoom-in rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-h5-green focus-visible:ring-offset-2"
          aria-label={`${alt}. Tap to see it bigger`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className={cn('max-w-full rounded-lg border border-[#CBD9F6] bg-white', className)} />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-h5-navy/80 px-2 py-1 text-[13px] font-semibold text-white">
            <Maximize2 className="h-3.5 w-3.5" aria-hidden /> Tap to enlarge
          </span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-white data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed inset-0 z-[60] flex flex-col focus:outline-none" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">{alt}</Dialog.Title>
          <div className="flex shrink-0 justify-end gap-2 p-3">
            <button
              type="button"
              onClick={toggle}
              className="grid h-11 w-11 place-items-center rounded-lg bg-h5-soft text-h5-text hover:bg-h5-ice"
              aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
            >
              {zoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
            </button>
            <Dialog.Close className="grid h-11 w-11 place-items-center rounded-lg bg-h5-navy text-white hover:bg-h5-navy/85" aria-label="Close">
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <div
            className={cn('min-h-0 flex-1 px-3 pb-3', zoomed ? 'overflow-auto' : 'overflow-hidden')}
            onClick={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              onClick={toggle}
              className={cn(
                zoomed ? 'max-w-none cursor-zoom-out' : 'h-full w-full cursor-zoom-in object-contain'
              )}
              style={zoomed ? { width: 'min(2000px, 200vw)' } : undefined}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

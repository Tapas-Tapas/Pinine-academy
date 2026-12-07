import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * The Pinene Academy mark (atom, "PA" and open book). Files are in public/brand:
 * pinene-mark.png for light backgrounds, pinene-mark-light.png (white and light green) for dark ones,
 * and pinene-logo*.png with the name underneath, for print or social media.
 * The browser-tab and phone icons are app/icon.png and app/apple-icon.png.
 */
export function LogoMark({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <Image
      src={onDark ? '/brand/pinene-mark-light.png' : '/brand/pinene-mark.png'}
      alt=""
      aria-hidden
      width={96}
      height={98}
      priority
      className={cn('h-10 w-10 shrink-0 object-contain', className)}
    />
  );
}

export function Logo({
  href = '/',
  onDark,
  mark = true,
  suffix,
  className,
}: {
  href?: string;
  onDark?: boolean;
  mark?: boolean;
  suffix?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={cn('flex items-center gap-2.5', className)} aria-label="Pinene Academy home">
      {mark && <LogoMark onDark={onDark} />}
      <span className={cn('font-display text-[17px] font-bold tracking-tight', onDark ? 'text-white' : 'text-ink')}>
        Pinene{' '}
        <span className={onDark ? 'text-brand-light' : 'text-teal'}>{suffix ?? 'Academy'}</span>
      </span>
    </Link>
  );
}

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
  size,
  className,
}: {
  href?: string;
  onDark?: boolean;
  mark?: boolean;
  suffix?: string;
  /** "lg": the site header and footer — a big mark with PINENE over ACADEMY in capitals and the "A Sure Success" line. */
  size?: 'lg';
  className?: string;
}) {
  if (size === 'lg') {
    return (
      <Link href={href} className={cn('flex min-w-0 shrink-0 items-center gap-2 md:gap-3', className)} aria-label="Pinene Academy home">
        {mark && (
          <LogoMark
            onDark={onDark}
            className={cn('h-[52px] w-[52px] md:h-16 md:w-16 xl:h-[76px] xl:w-[76px]', onDark && 'rounded-full bg-white p-1.5')}
          />
        )}
        <span className={cn('flex flex-col font-logo font-extrabold uppercase leading-[0.96]', onDark ? 'text-white' : 'text-h5-navy')}>
          <span className="text-[21px] md:text-[26px] xl:text-[29px]">Pinene</span>
          <span className={cn('text-[21px] md:text-[26px] xl:text-[29px]', onDark ? 'text-[#5FD23A]' : 'text-h5-green')}>Academy</span>
          <span className="mt-1 font-script text-[14px] font-normal normal-case leading-none md:text-[16px] xl:text-[18px]">A Sure Success</span>
        </span>
      </Link>
    );
  }
  return (
    <Link href={href} className={cn('flex items-center gap-2.5', className)} aria-label="Pinene Academy home">
      {mark && <LogoMark onDark={onDark} />}
      <span className={cn('font-head text-[18px] font-bold tracking-tight', onDark ? 'text-white' : 'text-h5-text')}>
        Pinene{' '}
        <span className={onDark ? 'text-h5-lime' : 'text-h5-green'}>{suffix ?? 'Academy'}</span>
      </span>
    </Link>
  );
}

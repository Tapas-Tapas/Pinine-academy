import Link from 'next/link';
import { cn } from '@/lib/utils';

export function LogoMark({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-[15px] font-bold',
        dark ? 'bg-ink text-white' : 'bg-teal text-white',
        className
      )}
    >
      P
    </span>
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
      {mark && <LogoMark />}
      <span className={cn('font-display text-[17px] font-bold tracking-tight', onDark ? 'text-white' : 'text-ink')}>
        Pinene{' '}
        <span className={onDark ? 'text-[#5FD3C1]' : 'text-teal'}>{suffix ?? 'Academy'}</span>
      </span>
    </Link>
  );
}

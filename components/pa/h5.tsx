import { cn } from '@/lib/utils';

/* Shared pieces of the Home concept 4 look, used by the home page and the inner website pages. */

/** The yellow brush stroke under a heading. */
export function Swoosh({ className, width = 170, style }: { className?: string; width?: number; style?: React.CSSProperties }) {
  return (
    <svg className={cn('block', className)} style={style} width={width} height="14" viewBox="0 0 150 14" aria-hidden="true">
      <path fill="#FFC61A" d="M1 12C40 3 95 0 149 5 100 3 45 6 1 13z" />
    </svg>
  );
}

/** Page width of the new design: up to 1440 px, 34 px sides on desktop, 26 px on tablet, 16 px on phones. */
export const H5_WRAP = 'mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px]';

/**
 * The light-blue title band at the top of an inner page, with a yellow line under it.
 * `children` sits on the right on wide screens (a search box, a button) and below the words on phones.
 */
export function PageBand({
  title,
  intro,
  children,
  className,
}: {
  title: React.ReactNode;
  intro?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn('relative overflow-hidden border-b-[3px] border-h5-yellow font-tight text-h5-text', className)}
      style={{ background: 'linear-gradient(100deg,#EAF5FF 0,#CBE6FF 40%,#8CC6FB 100%)' }}
    >
      <div className={cn(H5_WRAP, 'relative flex flex-col gap-[18px] pb-[22px] pt-[26px] md:flex-row md:items-end md:justify-between md:gap-7 md:pb-7 md:pt-14 xl:pb-[34px] xl:pt-[62px]')}>
        <div className="min-w-0">
          <h1 className="font-head text-[34px] font-bold leading-[1.1] tracking-[-0.01em] text-h5-text [font-stretch:90%] md:text-[46px]">{title}</h1>
          <Swoosh className="mt-1" />
          {intro && <p className="mt-2.5 max-w-[640px] text-[17px] font-medium md:mt-3.5 md:text-[18px]">{intro}</p>}
        </div>
        {children && <div className="relative z-[2] shrink-0">{children}</div>}
      </div>
    </section>
  );
}

/** A heading inside a white card. */
export function CardTitle({ children, className, as: As = 'h2' }: { children: React.ReactNode; className?: string; as?: 'h2' | 'h3' }) {
  return <As className={cn('font-head text-[23px] font-bold leading-[1.2] text-h5-text [font-stretch:90%] md:text-[25px]', className)}>{children}</As>;
}

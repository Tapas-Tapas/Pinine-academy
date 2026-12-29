import type { ReactNode } from 'react';

/**
 * Shared layout for the Privacy Policy and Terms of Use.
 *
 * DRAFT: while true, a notice shows at the top and every <Fill> is highlighted,
 * so the client can see what they still have to supply. Replace each <Fill>
 * with the real text and set DRAFT to false before launch.
 */
export const DRAFT = false;

/** A detail only the client can supply, e.g. the registered business name. */
export function Fill({ children }: { children: ReactNode }) {
  if (!DRAFT) return <>{children}</>;
  return <mark className="rounded bg-h5-yellow/30 px-1 text-h5-text">[{children}]</mark>;
}

export type LegalSection = { id: string; title: string; body: ReactNode };

export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: ReactNode;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px] pb-24 pt-8 md:pb-20 md:pt-14">
      {DRAFT && (
        <p role="note" className="mb-8 max-w-3xl rounded-2xl border border-h5-yellow/50 bg-h5-yellow/10 px-4 py-3 text-[15px] text-h5-text">
          <strong>Draft for approval.</strong> Highlighted text in [brackets] still needs the academy&apos;s details.
          Please have this checked by a lawyer before the site goes live.
        </p>
      )}
      <div className="grid gap-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-14">
        <nav aria-label="On this page" className="hidden md:block">
          <div className="sticky top-[124px]">
            <p className="mb-3 text-[15px] font-semibold text-h5-text">On this page</p>
            <ol className="space-y-2 text-[15px] text-h5-muted">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="hover:text-h5-text">{s.title}</a>
                </li>
              ))}
            </ol>
          </div>
        </nav>
        <article className="max-w-3xl">
          <h1 className="font-head text-3xl font-bold text-h5-text md:text-4xl">{title}</h1>
          <p className="mt-2 text-[15px] text-h5-muted">Last updated {updated}</p>
          <div className="mt-6 space-y-4 leading-relaxed text-h5-text/85">{intro}</div>
          {sections.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-[124px] border-t border-h5-edge pt-8 mt-10">
              <h2 id={`${s.id}-title`} className="font-head text-xl font-semibold text-h5-text md:text-2xl">{s.title}</h2>
              <div className="legal-body mt-4 space-y-4 leading-relaxed text-h5-text/85">{s.body}</div>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}

/** A bulleted list with the site's spacing. */
export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-h5-green">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

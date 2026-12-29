'use client';

import { Children, cloneElement, Fragment, isValidElement } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export function AdminHeader({
  title,
  sub,
  back,
  children,
}: {
  title: string;
  sub?: React.ReactNode;
  back?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="h5-link -mt-2 mb-0.5 min-h-10 text-[15px]">
            <ChevronLeft className="h-4 w-4" aria-hidden /> {back.label}
          </Link>
        )}
        <h1 className="font-head text-[30px] font-bold leading-[1.1] text-h5-text [font-stretch:90%] md:text-[36px]">{title}</h1>
        {sub && <p className="mt-[5px] font-medium text-[#3B4675]">{sub}</p>}
      </div>
      {children && <div className="flex w-full flex-wrap items-center gap-2.5 max-md:[&>*]:flex-[1_1_auto] md:w-auto">{children}</div>}
    </div>
  );
}

export function AdminBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-[18px] md:gap-[22px]', className)}>{children}</div>;
}

/** Colour of each status label, using the site's small coloured tags. */
export function StatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  const map: Record<string, [string, string?]> = {
    LIVE: ['Live', 'r'],
    ONGOING: ['Live', 'r'],
    SCHEDULED: ['Scheduled', 'v'],
    UPCOMING: ['Scheduled', 'v'],
    DRAFT: ['Draft'],
    PUBLISHED: ['Published', 'g'],
    ACTIVE: ['Published', 'g'],
    COMPLETED: ['Completed', 'b'],
    EXPIRED: ['Expired'],
    CLOSED: ['Closed', 'y'],
    RESULTS: ['Results out', 'g'],
  };
  const [label, k] = map[s] || [status];
  return (
    <span className="h5-k" data-k={k}>
      {label}
    </span>
  );
}

/**
 * A white card holding a table. On phones each row becomes a small card: the first cell is the title
 * and the others show their column name in front, so nothing needs sideways scrolling.
 */
export function Table({ head, children, className }: { head: (string | { label: string; className?: string })[]; children: React.ReactNode; className?: string }) {
  const labels = head.map((h) => (typeof h === 'string' ? h : h.label));
  const label = (row: React.ReactNode): React.ReactNode => {
    if (!isValidElement<{ children?: React.ReactNode }>(row)) return row;
    if (row.type === Fragment) return Children.map(row.props.children, label);
    if (row.type !== 'tr') return row;
    let i = 0;
    return cloneElement(
      row,
      {},
      Children.map(row.props.children, (cell) => {
        if (!isValidElement(cell)) return cell;
        const l = labels[i++] || '';
        return cloneElement(cell as React.ReactElement<{ 'data-l'?: string }>, { 'data-l': l });
      }),
    );
  };
  return (
    <div className={cn('h5-card !px-4 !py-2 md:!px-[22px] md:!py-3', className)}>
      <div className="lg:overflow-x-auto">
        <table className="pa-rt w-full text-left lg:min-w-[640px]">
          <thead>
            <tr>
              {head.map((h, i) => {
                const o = typeof h === 'string' ? { label: h } : h;
                return (
                  <th key={i} className={cn('whitespace-nowrap border-b-2 border-[#CBD9F6] px-3 py-2.5 text-[15px] font-semibold text-[#3B4675] first:pl-0 last:pr-0', o.className)}>
                    {o.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>{Children.map(children, label)}</tbody>
        </table>
      </div>
    </div>
  );
}

export function Td({ children, className, ...rest }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return (
    <td className={cn('px-3 py-[13px] align-middle text-[16px] font-medium first:pl-0 last:pr-0', className)} {...rest}>
      {children}
    </td>
  );
}

export function FormCard({ title, hint, children, action, className }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn('h5-card', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-head text-[23px] font-bold leading-[1.2] [font-stretch:90%] md:text-[25px]">{title}</h2>
          {hint && <p className="mt-1 text-[15px] text-[#3B4675]">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="h5-label">{label}</span>
      {hint && <span className="-mt-1 mb-1.5 block text-[14px] text-[#3B4675]">{hint}</span>}
      {children}
    </label>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2.5 py-1 text-[16px]">
      <input type="checkbox" className="h-5 w-5 accent-h5-green" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Sticky action bar on mobile for long admin forms, sitting above the phone menu bar. */
export function MobileActions({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-x-0 bottom-[78px] z-30 grid grid-cols-[1fr_1.6fr] gap-3 border-t border-[#D5DEF5] bg-white p-3 md:hidden">{children}</div>;
}

const ACTION_WORDS: Record<string, string> = {
  'teammember.reorder': 'Team order changed',
  'exam.create': 'Exam created',
  'exam.update': 'Exam edited',
  'exam.schedule': 'Exam scheduled',
  'exam.publish_results': 'Results published',
  'exam.extend_window': 'Exam window extended',
  'exam.import_questions': 'Questions imported',
  'attempt.extend': 'Student given more time',
  'notice.create': 'Notice created',
  'notice.publish': 'Notice published',
  'notice.schedule': 'Notice scheduled',
  'book.create': 'Book added',
  'book.update': 'Book edited',
  'book.deactivate': 'Book hidden',
  'order.transition': 'Order status changed',
  'order.mark_paid': 'Order marked paid',
  'student.update': 'Student account changed',
  'question.create': 'Question added',
  'question.update': 'Question edited',
  'question.delete': 'Question deleted',
  'home_stat.update': 'Home page number changed',
  'toppers_week.create': 'Toppers week added',
  'toppers_week.update': 'Weekly toppers edited',
  'toppers_week.publish': 'Weekly toppers published',
  'toppers_week.unpublish': 'Weekly toppers unpublished',
  'toppers_week.delete': 'Toppers week deleted',
  'homespotlight.update': 'Home page spotlight edited',
  'homespotlight.create': 'Home page spotlight added',
};

/** What admins call each kind of record (entries store the code's name, like "books.Book"). */
const TARGET_NOUN: Record<string, string> = {
  user: 'Student',
  book: 'Book',
  exam: 'Exam',
  question: 'Question',
  notice: 'Notice',
  order: 'Order',
  attempt: 'Attempt',
  toppersweek: 'Toppers week',
  homespotlight: 'Spotlight',
  homestat: 'Home page number',
  teammember: 'Team member',
};

const VERB: Record<string, string> = { create: 'added', update: 'edited', delete: 'deleted' };

type Activity = { action: string; target_type?: string; target_id?: string; before?: Record<string, unknown> | null; after?: Record<string, unknown> | null };

/** "Book edited: Physics Module 1", or "Student account changed (#2)" when the entry holds no name. */
export const activityText = (a: Activity) => {
  const kind = (a.target_type || '').split('.').pop()!.toLowerCase();
  const noun = TARGET_NOUN[kind] || kind;
  const [obj, verb] = a.action.split('.');
  const words = ACTION_WORDS[a.action] || (VERB[verb] ? `${TARGET_NOUN[obj.replace(/_/g, '')] || noun || obj} ${VERB[verb]}` : a.action.replace(/[._]/g, ' '));
  const data = { ...(a.before || {}), ...(a.after || {}) };
  const name = ['title', 'name', 'order_number', 'label'].map((k) => data[k]).find((v) => typeof v === 'string' && v);
  if (name) return `${words}: ${name}`;
  return a.target_id ? `${words} (#${a.target_id})` : words;
};

export const shortAgo = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 6e4));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

/** Exam status as the admin sees it: draft → scheduled → live → closed → results out.
 * Practice and PYQ papers go straight from draft to "Open". */
export function ExamStatusPill({ exam }: { exam: { status?: string; category?: string } }) {
  const s = exam.status || 'draft';
  if (exam.category && exam.category !== 'live' && s !== 'draft')
    return (
      <span className="h5-k" data-k="g">
        Open
      </span>
    );
  return <StatusPill status={s === 'published' ? 'RESULTS' : s} />;
}

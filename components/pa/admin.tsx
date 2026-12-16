'use client';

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
    <div className="flex flex-col gap-4 px-4 pt-5 sm:flex-row sm:items-end sm:justify-between md:px-8 md:pt-7">
      <div>
        {back && (
          <Link href={back.href} className="mb-1 inline-flex items-center gap-1 text-[13px] font-semibold text-teal">
            <ChevronLeft className="h-3.5 w-3.5" /> {back.label}
          </Link>
        )}
        <h1 className="font-display text-[26px] font-bold leading-tight md:text-[28px]">{title}</h1>
        {sub && <p className="mt-0.5 text-[14px] text-slate">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function AdminBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('space-y-4 px-4 pt-5 md:px-8 md:pt-6', className)}>{children}</div>;
}

export function StatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  const map: Record<string, [string, string]> = {
    LIVE: ['Live', 'bg-live-soft text-live'],
    ONGOING: ['Live', 'bg-live-soft text-live'],
    SCHEDULED: ['Scheduled', 'bg-mustard-soft text-mustard-dark'],
    UPCOMING: ['Scheduled', 'bg-mustard-soft text-mustard-dark'],
    DRAFT: ['Draft', 'bg-paper-2 text-ink'],
    PUBLISHED: ['Published', 'bg-teal-soft text-teal'],
    ACTIVE: ['Published', 'bg-teal-soft text-teal'],
    COMPLETED: ['Completed', 'bg-brand-blue-soft text-brand-blue'],
    EXPIRED: ['Expired', 'bg-paper-2 text-slate'],
    CLOSED: ['Closed', 'bg-brand-blue-soft text-brand-blue'],
    RESULTS: ['Results out', 'bg-teal-soft text-teal'],
  };
  const [label, cls] = map[s] || [status, 'bg-paper-2 text-ink'];
  return <span className={cn('tag', cls)}>{label}</span>;
}

export function Table({ head, children, className }: { head: (string | { label: string; className?: string })[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('pa-card overflow-x-auto', className)}>
      <table className="w-full min-w-[640px] text-left text-[14px]">
        <thead className="bg-paper/70 text-[12px] text-slate">
          <tr>
            {head.map((h, i) => {
              const o = typeof h === 'string' ? { label: h } : h;
              return (
                <th key={i} className={cn('px-4 py-2.5 font-medium first:pl-5 last:pr-5', o.className)}>
                  {o.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn('px-4 py-3 first:pl-5 last:pr-5', className)}>{children}</td>;
}

export function FormCard({ title, hint, children, action, className }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn('pa-card p-5', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[17px] font-semibold">{title}</h2>
          {hint && <p className="mt-0.5 text-[13px] text-slate">{hint}</p>}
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
      <span className="field-label">{label}</span>
      {hint && <span className="-mt-1 mb-1.5 block text-[12px] text-slate">{hint}</span>}
      {children}
    </label>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 py-1 text-[14px]">
      <input type="checkbox" className="check" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Sticky action bar on mobile for long admin forms. */
export function MobileActions({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-x-0 bottom-[57px] z-30 grid grid-cols-[1fr_1.6fr] gap-3 border-t border-line bg-white p-3 md:hidden">{children}</div>;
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
  if (exam.category && exam.category !== 'live' && s !== 'draft') return <span className="tag bg-teal-soft text-teal">Open</span>;
  return <StatusPill status={s === 'published' ? 'RESULTS' : s} />;
}

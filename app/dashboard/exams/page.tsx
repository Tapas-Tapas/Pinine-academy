'use client';

import Link from 'next/link';
import { useExams, usePYQs } from '@/lib/data';
import { examWhen } from '@/lib/pinene';
import { DashHeader, Panel } from '@/components/pa/dash';
import { ExamBadge, ExamMetaLine, StatusLabel, useExamAction } from '@/components/pa/exam';
import { NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { cn } from '@/lib/utils';

export default function MyExamsPage() {
  const { items: exams } = useExams();
  const { items: pyqs } = usePYQs();
  const action = useExamAction();
  const open = exams.filter((e) => e.current_status !== 'COMPLETED');
  const registered = open.filter((e) => action.isRegistered(e.id) || e.current_status === 'ONGOING');
  const others = open.filter((e) => !registered.includes(e));
  const done = exams.filter((e) => e.current_status === 'COMPLETED');

  const Row = ({ e }: { e: (typeof exams)[number] }) => {
    const label = action.label(e);
    return (
      <li className="flex flex-wrap items-center gap-3 py-3.5">
        <ExamBadge exam={e} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] font-semibold">{e.title}</span>
            <StatusLabel exam={e} />
          </span>
          <span className="block text-[12px] text-slate">
            <ExamMetaLine exam={e} /> · {examWhen(e)}
          </span>
        </span>
        {label === NEEDS_ACCESS ? (
          <NeedsAccess size="sm" />
        ) : (
          <button onClick={() => action.go(e)} disabled={label === 'Registered'} className={cn('btn btn-sm', label === 'Start test' || label === 'Attempt' ? 'btn-teal' : 'btn-soft')}>
            {label}
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      <DashHeader title="My exams" sub="Tests you registered for, tests open for registration, and practice papers.">
        <Link href="/examinations" className="btn btn-teal">Browse tests</Link>
      </DashHeader>
      <div className="space-y-4 px-4 pt-6 md:px-8">
        <Panel title="Live and registered">
          {registered.length ? <ul className="divide-y divide-line">{registered.map((e) => <Row key={e.id} e={e} />)}</ul> : <p className="py-4 text-sm text-slate">You haven&apos;t registered for a test yet. Pick one below.</p>}
        </Panel>
        <Panel title="Open for registration">
          {others.length ? <ul className="divide-y divide-line">{others.map((e) => <Row key={e.id} e={e} />)}</ul> : <p className="py-4 text-sm text-slate">No other tests are scheduled right now.</p>}
        </Panel>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <Panel title="PYQ papers">
            <ul className="divide-y divide-line">{pyqs.slice(0, 4).map((e) => <Row key={e.id} e={e} />)}</ul>
          </Panel>
          <Panel title="Completed">
            {done.length ? <ul className="divide-y divide-line">{done.map((e) => <Row key={e.id} e={e} />)}</ul> : <p className="py-4 text-sm text-slate">Completed tests appear here once their window closes.</p>}
          </Panel>
        </div>
      </div>
      {action.dialog}
    </>
  );
}

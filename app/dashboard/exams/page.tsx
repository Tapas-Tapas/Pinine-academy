'use client';

import Link from 'next/link';
import { useExams, usePYQs } from '@/lib/data';
import { examWhen } from '@/lib/pinene';
import { DashBody, DashHeader, Panel } from '@/components/pa/dash';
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
      <li className="flex flex-wrap items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
        <ExamBadge exam={e} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <strong className="text-[17px] leading-[1.3]">{e.title}</strong>
            <StatusLabel exam={e} />
          </span>
          <span className="block text-[15px] text-[#3B4675]">
            <ExamMetaLine exam={e} />, {examWhen(e)}
          </span>
        </span>
        {label === NEEDS_ACCESS ? (
          <NeedsAccess size="sm" />
        ) : (
          label === 'Registered' ? (
            <span className="h5-k" data-k="g">
              Registered
            </span>
          ) : (
            <button type="button" onClick={() => action.go(e)} className={cn('h5-btn', label === 'Start test' ? 'h5-btn-yellow' : label === 'Attempt' ? 'h5-btn-green' : 'h5-btn-violet')}>
              {label}
            </button>
          )
        )}
      </li>
    );
  };

  return (
    <>
      <DashHeader title="My exams" sub="Tests you registered for, tests open for registration, and practice papers.">
        <Link href="/examinations" className="h5-btn h5-btn-green max-md:w-full">Browse tests</Link>
      </DashHeader>
      <DashBody>
        <Panel title="Live and registered">
          {registered.length ? <ul className="divide-y divide-[#DDE5F8]">{registered.map((e) => <Row key={e.id} e={e} />)}</ul> : <p className="text-[16px] text-[#3B4675]">You haven&apos;t registered for a test yet. Pick one below.</p>}
        </Panel>
        <Panel title="Open for registration">
          {others.length ? <ul className="divide-y divide-[#DDE5F8]">{others.map((e) => <Row key={e.id} e={e} />)}</ul> : <p className="text-[16px] text-[#3B4675]">No other tests are scheduled right now.</p>}
        </Panel>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] md:gap-[22px] xl:grid-cols-2">
          <Panel title="PYQ papers">
            <ul className="divide-y divide-[#DDE5F8]">{pyqs.slice(0, 4).map((e) => <Row key={e.id} e={e} />)}</ul>
          </Panel>
          <Panel title="Completed">
            {done.length ? <ul className="divide-y divide-[#DDE5F8]">{done.map((e) => <Row key={e.id} e={e} />)}</ul> : <p className="text-[16px] text-[#3B4675]">Completed tests appear here once their window closes.</p>}
          </Panel>
        </div>
      </DashBody>
      {action.dialog}
    </>
  );
}

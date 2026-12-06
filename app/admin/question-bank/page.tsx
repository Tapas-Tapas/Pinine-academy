'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { useList } from '@/lib/data';
import { ApiExam } from '@/lib/pinene';
import { AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { AdminQuestion } from '@/components/pa/QuestionEditor';
import { Spinner } from '@/components/pa/Section';

export default function QuestionBankPage() {
  const { items: exams } = useList<ApiExam>('/admin/exams?page_size=100', null);
  const [exam, setExam] = useState('');
  const { items: all, loading, error } = useList<AdminQuestion>(`/admin/questions${exam ? `?exam=${exam}` : ''}`, null);
  const [subject, setSubject] = useState('All');
  const [q, setQ] = useState('');

  const titles = useMemo(() => Object.fromEntries(exams.map((e) => [e.id, e.title])), [exams]);
  const subjects = useMemo(() => ['All', ...Array.from(new Set(all.map((x) => x.subject)))], [all]);
  const list = all.filter((x) => (subject === 'All' || x.subject === subject) && (!q || `${x.text} ${x.topic} ${x.chapter}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <>
      <AdminHeader title="Question bank" sub="Every question in every exam. Edit questions from their exam.">
        <Link href="/admin/examinations/create" className="btn btn-teal">
          Create exam
        </Link>
      </AdminHeader>
      <AdminBody>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select className="field sm:w-72" value={exam} onChange={(e) => setExam(e.target.value)} aria-label="Exam">
              <option value="">All exams</option>
              {exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
            <div className="seg max-w-full self-start overflow-x-auto">
              {subjects.map((s) => (
                <button key={s} data-active={subject === s} onClick={() => setSubject(s)} className="whitespace-nowrap">
                  {s}
                </button>
              ))}
            </div>
          </div>
          <label className="relative">
            <span className="sr-only">Search questions</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
            <input className="field w-full pl-9 lg:w-72" placeholder="Search question text or topic" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <p className="rounded-lg bg-live-soft px-3 py-2 text-sm text-live">Could not load questions. Check that the backend is running.</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Question', 'Subject', 'Topic', 'Answer', 'Exam', { label: '', className: 'text-right' }]}>
            {list.map((x) => (
              <tr key={x.id}>
                <Td className="max-w-[420px]">
                  <span className="line-clamp-2">{x.text}</span>
                </Td>
                <Td>{x.subject}</Td>
                <Td>{x.topic || '—'}</Td>
                <Td className="whitespace-nowrap">
                  {x.qtype === 'mcq' ? `${(x.correct_option || '?').toUpperCase()} · ${x.options.find((o) => o.id === x.correct_option)?.text || ''}`.slice(0, 40) : Number(x.numeric_answer)}
                </Td>
                <Td className="whitespace-nowrap">{titles[x.exam] || `#${x.exam}`}</Td>
                <Td className="text-right text-[13px] font-semibold">
                  <Link href={`/admin/examinations/${x.exam}/edit#questions`} className="text-teal">
                    Open
                  </Link>
                </Td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <Td className="py-10 text-center text-slate">{all.length ? 'No questions match.' : 'No questions yet. Add them while creating an exam.'}</Td>
              </tr>
            )}
          </Table>
        )}
      </AdminBody>
    </>
  );
}

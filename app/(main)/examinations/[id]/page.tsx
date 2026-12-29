'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { Countdown, StatusLabel, TypeTag, useExamAction } from '@/components/pa/exam';
import { LockedTestNote, NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { accessKind } from '@/lib/access';
import { Spinner, Unreachable, isUnreachable } from '@/components/pa/Section';
import { ApiExam, Exam, examMeta, fmtDay, fmtDuration, fmtTime, fromApiExam } from '@/lib/pinene';

export default function ExamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [exam, setExam] = useState<Exam | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const action = useExamAction();

  useEffect(() => {
    apiClient
      .get<ApiExam>(`/exams/${id}`)
      .then((r) => setExam(fromApiExam(r.data)))
      .catch((err) => {
        setExam(null);
        setFailed(isUnreachable(err));
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  if (failed) return <Unreachable what="this test" />;

  if (!exam)
    return (
      <div className="mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px] py-20 text-center">
        <h1 className="font-head text-2xl font-bold">This test isn&apos;t available</h1>
        <p className="mt-2 text-h5-muted">It may have been removed or not published yet.</p>
        <Link href="/examinations" className="h5-btn h5-btn-green mt-5">
          See all tests
        </Link>
      </div>
    );

  const m = examMeta(exam);
  const start = new Date(exam.start_datetime);
  const end = new Date(exam.end_datetime);
  const label = action.label(exam);

  return (
    <div className="mx-auto w-full px-4 md:px-[26px] max-w-3xl py-8 md:py-12">
      <Link href="/examinations" className="inline-flex items-center gap-1 text-[15px] font-semibold text-h5-muted hover:text-h5-text">
        <ChevronLeft className="h-4 w-4" /> All tests
      </Link>
      <div className="h5-box mt-4 p-6 md:p-8">
        <div className="flex items-center gap-2">
          <TypeTag type={m.type} />
          <StatusLabel exam={exam} />
        </div>
        <h1 className="mt-3 font-head text-[28px] font-bold leading-tight md:text-[34px]">{exam.title}</h1>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Date', exam.kind ? 'Anytime' : fmtDay(start)],
            ['Window', exam.kind ? 'Open' : `${fmtTime(start)}–${fmtTime(end)}`],
            ['Duration', fmtDuration(exam.duration_minutes)],
            ['Format', `${m.questions} Qs · ${m.marks} marks`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-h5-soft p-3.5">
              <dt className="text-[13px] text-h5-muted">{k}</dt>
              <dd className="mt-0.5 text-[15px] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {exam.current_status === 'UPCOMING' && (
          <div className="mt-6">
            <p className="mb-2 text-[15px] font-semibold">Opens in</p>
            <Countdown target={exam.start_datetime} />
          </div>
        )}
        <h2 className="mt-8 font-head text-lg font-semibold">Instructions</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[16px] leading-relaxed text-h5-muted">
          {(exam.description || '').split(/\n+|\.\s+/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean).map((s, i) => (
            <li key={i}>{s}.</li>
          ))}
          <li>Sections: {m.subjects.join(', ')}. Correct answer +4, wrong answer −1.</li>
          <li>Your answers save as you go. The test submits itself when time runs out.</li>
        </ul>
        {action.locked(exam) && <LockedTestNote kind={accessKind(exam)} />}
        <div className="mt-8 flex flex-wrap gap-3">
          {label === NEEDS_ACCESS ? (
            <NeedsAccess size="lg" />
          ) : (
            <button onClick={() => action.go(exam)} disabled={label === 'Registered'} className="h5-btn h5-btn-green h5-btn-lg">
              {label === 'Register' ? 'Register for this test' : label}
            </button>
          )}
          <Link href="/examinations" className="h5-btn h5-btn-line h5-btn-lg">
            Back to tests
          </Link>
        </div>
      </div>
      {action.dialog}
    </div>
  );
}

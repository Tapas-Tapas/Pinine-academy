'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BookCover } from '@/components/pa/BookCover';
import { BookCard } from '@/components/pa/BookCard';
import { Countdown, ExamBadge, ExamCard, useExamAction } from '@/components/pa/exam';
import { Kicker } from '@/components/pa/Section';
import { useBooks, useExams, useNotices, usePYQs } from '@/lib/data';
import { Exam, bookFilterKey, dayMonth, examMeta, fmtDuration, noticeType } from '@/lib/pinene';
import { cn } from '@/lib/utils';

const PREPARING = ['JEE Main', 'JEE Advanced', 'NEET', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];
const BOOK_FILTERS = ['All', 'Class 9–10', 'Class 11–12', 'JEE', 'NEET'];

export default function HomePage() {
  const { items: exams } = useExams();
  const { items: pyqs } = usePYQs();
  const { items: books } = useBooks();
  const { items: notices } = useNotices();
  const action = useExamAction();
  const [prep, setPrep] = useState('JEE Main');
  const [tab, setTab] = useState<'live' | 'pyq' | 'done'>('live');
  const [bookFilter, setBookFilter] = useState('All');

  const upcoming = exams.filter((e) => e.current_status !== 'COMPLETED');
  const featured: Exam | undefined =
    exams.filter((e) => e.current_status === 'UPCOMING').sort((a, b) => +new Date(a.start_datetime) - +new Date(b.start_datetime))[0] ||
    upcoming[0];

  const tabExams = useMemo(() => {
    if (tab === 'pyq') return pyqs.slice(0, 3);
    if (tab === 'done') return exams.filter((e) => e.current_status === 'COMPLETED').slice(0, 3);
    const live = exams.filter((e) => e.current_status === 'ONGOING');
    const up = exams.filter((e) => e.current_status === 'UPCOMING');
    return [...live, ...up, ...pyqs].slice(0, 3);
  }, [tab, exams, pyqs]);

  const shownBooks = books.filter((b) => bookFilter === 'All' || bookFilterKey(b).includes(bookFilter)).slice(0, 4);

  return (
    <>
      {/* ---------------- Hero ---------------- */}
      <section className="container grid grid-cols-[minmax(0,1fr)] gap-10 pb-14 pt-8 md:grid-cols-[1.15fr_1fr] md:gap-12 md:pb-20 md:pt-16">
        <div>
          <Kicker>JEE · NEET · Boards Class 9–12</Kicker>
          <h1 className="mt-4 font-display text-[38px] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[52px] lg:text-[60px]">
            Study from our books.
            <span className="block text-teal">Test like the real exam.</span>
          </h1>
          <p className="mt-5 max-w-[470px] text-[15px] leading-relaxed text-slate md:text-base">
            Exam-focused publications for Classes 9–12, plus timed mock tests and previous-year papers in the exact NTA computer-based
            format, with instant results and topic-wise analysis.
          </p>
          <div className="mt-7 hidden gap-3 sm:flex">
            <Link href="/books" className="btn btn-ink btn-lg">
              Explore books <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/examinations" className="btn btn-outline btn-lg">
              Start a mock test
            </Link>
          </div>
          <p className="mt-7 text-[13px] font-medium text-slate">I&apos;m preparing for</p>
          <div className="-mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="I'm preparing for">
            {PREPARING.map((p) => (
              <Link
                key={p}
                href={`/examinations?type=${encodeURIComponent(p)}`}
                data-active={prep === p}
                onMouseEnter={() => setPrep(p)}
                onFocus={() => setPrep(p)}
                className="chip shrink-0"
              >
                {p}
              </Link>
            ))}
          </div>
        </div>

        <div className="relative">
          {featured && <FeaturedTest exam={featured} onRegister={() => action.go(featured)} label={action.label(featured)} />}
          <div className="mt-6 hidden items-end justify-center gap-3 md:flex" aria-hidden>
            <HeroBook title="Mastering Physics" tone="ink" label="Pinene · Class 11" delay={0} />
            <HeroBook title="Ace Biology" tone="teal" label="Pinene · NEET" delay={120} tall />
            <HeroBook title="JEE Maths" tone="mustard" label="Pinene · JEE" delay={240} />
          </div>
        </div>
      </section>

      {/* ---------------- Stats band ---------------- */}
      <section className="bg-ink text-white">
        <dl className="container grid grid-cols-2 gap-y-6 py-7 md:grid-cols-4">
          {[
            ['[X]+', 'students registered'],
            ['[X]', 'mock tests conducted'],
            ['[X]', 'titles published'],
            ['[YEAR]–2026', 'previous-year papers'],
          ].map(([v, l]) => (
            <div key={l}>
              <dt className="sr-only">{l}</dt>
              <dd className="font-display text-[26px] font-semibold leading-none">{v}</dd>
              <dd className="mt-1.5 text-[13px] text-white/60">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ---------------- Mock tests ---------------- */}
      <section className="container py-14 md:py-20">
        <Kicker>Mock tests</Kicker>
        <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h2 className="font-display text-[28px] font-bold leading-tight md:text-[34px]">Practise in the real exam interface</h2>
          <div className="seg self-start" role="tablist">
            {(
              [
                ['live', 'Live & upcoming'],
                ['pyq', 'PYQ papers'],
                ['done', 'Completed'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} data-active={tab === k} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {/* desktop cards */}
        <div className="mt-7 hidden gap-4 md:grid md:grid-cols-3">
          {tabExams.map((e) => (
            <ExamCard key={e.id} exam={e} onAction={() => action.go(e)} actionLabel={action.label(e)} />
          ))}
          {!tabExams.length && <p className="text-sm text-slate">No tests here yet. New tests are announced on the notice board.</p>}
        </div>
        {/* mobile compact list */}
        <ul className="pa-card mt-6 divide-y divide-line md:hidden">
          {tabExams.map((e) => {
            const m = examMeta(e);
            const { day, month } = dayMonth(e.start_datetime);
            return (
              <li key={e.id}>
                <button onClick={() => action.go(e)} className="flex w-full items-center gap-3 p-3.5 text-left">
                  <ExamBadge exam={e} className="h-10 w-10 text-[10px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{e.title}</span>
                    <span className="block text-[12px] text-slate">
                      {m.questions} Qs · {fmtDuration(e.duration_minutes)}
                    </span>
                  </span>
                  <span className={cn('text-[11px] font-bold', e.current_status === 'ONGOING' ? 'text-live' : 'text-ink')}>
                    {e.kind === 'PYQ' ? 'PYQ' : e.current_status === 'ONGOING' ? 'LIVE' : `${day} ${month}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Link href="/examinations" className="mt-5 inline-block text-sm font-semibold text-teal hover:underline">
          See all tests →
        </Link>
      </section>

      {/* ---------------- Books ---------------- */}
      <section className="container pb-14 md:pb-20">
        <Kicker tone="mustard">Publications</Kicker>
        <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h2 className="font-display text-[28px] font-bold leading-tight md:text-[34px]">Books for every class and exam</h2>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
            {BOOK_FILTERS.map((f) => (
              <button key={f} data-active={bookFilter === f} onClick={() => setBookFilter(f)} className="chip shrink-0">
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {shownBooks.map((b) => (
            <BookCard key={b.id} book={b} variant="home" />
          ))}
        </div>
      </section>

      {/* ---------------- Analysis band ---------------- */}
      <section className="container pb-14 md:pb-20">
        <div className="grid items-center gap-8 rounded-3xl bg-teal p-7 text-white md:grid-cols-2 md:p-12">
          <div>
            <Kicker tone="onDark">After every test</Kicker>
            <h2 className="mt-4 font-display text-[28px] font-bold leading-tight text-white md:text-[34px]">
              Know exactly which chapter to revise
            </h2>
            <p className="mt-3 max-w-[420px] text-[15px] leading-relaxed text-white/80">
              Every result shows your accuracy by subject and topic, time per question and your rank. Weak topics link straight to the
              matching chapter in our books.
            </p>
          </div>
          <div className="rounded-2xl bg-white p-5 text-ink shadow-pop">
            <div className="flex items-center justify-between">
              <p className="font-display font-semibold">Mock Test 04 · Your result</p>
              <p className="num font-display font-semibold">212 / 300</p>
            </div>
            {[
              ['Physics', 62],
              ['Chemistry', 81],
              ['Mathematics', 69],
            ].map(([s, v]) => (
              <div key={s} className="mt-3.5">
                <div className="flex justify-between text-[13px]">
                  <span>{s}</span>
                  <span className="font-semibold">{v}%</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-paper-2">
                  <div className="h-full rounded-full bg-teal" style={{ width: `${v}%` }} />
                </div>
              </div>
            ))}
            <div className="mt-4 flex items-center justify-between rounded-lg bg-mustard-soft px-3 py-2.5 text-[13px]">
              <span>
                <b>Weak topic:</b> Rotational Motion (38%)
              </span>
              <Link href="/books/1" className="font-semibold text-teal">
                Open chapter 7 →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Notices + toppers ---------------- */}
      <section className="container grid gap-5 pb-16 md:grid-cols-2 md:pb-24">
        <div className="pa-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Notice board</h2>
            <Link href="/notices" className="text-sm font-semibold text-teal">
              View all →
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {notices.slice(0, 4).map((n) => {
              const { day, month } = dayMonth(n.publish_date);
              const t = noticeType(n.category);
              return (
                <li key={n.id}>
                  <Link href={`/notices#n${n.id}`} className="flex items-center gap-4 py-3.5 hover:text-teal">
                    <span className="w-9 text-center leading-none">
                      <span className="block font-display text-lg font-semibold">{day}</span>
                      <span className="text-[10px] font-semibold text-slate">{month}</span>
                    </span>
                    <span className="flex-1 text-[14px]">{n.title}</span>
                    <span className={cn('tag uppercase', t.cls)}>{t.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="rounded-2xl bg-ink p-6 text-white">
          <h2 className="font-display text-xl font-bold text-white">Our toppers</h2>
          <p className="mt-1 text-sm text-white/60">Real students, real ranks, with photos and written permission.</p>
          <ul className="mt-5 space-y-3">
            {[
              ['A', 'JEE Main [YEAR]'],
              ['B', 'NEET [YEAR]'],
              ['C', 'CBSE Class 12 [YEAR]'],
            ].map(([i, exam]) => (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-white/5 p-3.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-sm font-semibold">{i}</span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">[STUDENT NAME]</span>
                  <span className="text-[12px] text-white/55">{exam}</span>
                </span>
                <span className="font-display font-semibold text-mustard">[RANK]</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {action.dialog}
    </>
  );
}

function FeaturedTest({ exam, onRegister, label }: { exam: Exam; onRegister: () => void; label: string }) {
  const m = examMeta(exam);
  const live = exam.current_status === 'ONGOING';
  const start = new Date(exam.start_datetime);
  const isSunday = start.getDay() === 0;
  return (
    <div className="pa-card relative z-10 p-5 shadow-pop md:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="tag bg-live-soft uppercase text-live">
          <span className="h-1.5 w-1.5 animate-blink rounded-full bg-live" />
          {live ? 'Live now' : isSunday ? 'Live this Sunday' : 'Next live test'}
        </span>
        <span className="text-[12px] text-slate">Free for registered students</span>
      </div>
      <h2 className="mt-3 font-display text-xl font-semibold">{exam.title}</h2>
      <p className="mt-1 text-[13px] text-slate">
        {m.subjects.join(' · ')} · {m.questions} questions · {m.marks} marks · {fmtDuration(exam.duration_minutes)}
      </p>
      <div className="mt-4">
        <Countdown target={live ? exam.end_datetime : exam.start_datetime} />
      </div>
      <button onClick={onRegister} className="btn btn-teal btn-lg mt-4 w-full">
        {label === 'Register' ? 'Register for this test' : label}
      </button>
    </div>
  );
}

function HeroBook({ title, tone, label, delay, tall }: { title: string; tone: any; label: string; delay: number; tall?: boolean }) {
  return (
    <BookCover
      book={{ id: 0, title, subject: '' }}
      tone={tone}
      label={label}
      size="lg"
      className={cn('animate-book-rise', tall ? 'mb-5 h-[216px]' : '')}
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}

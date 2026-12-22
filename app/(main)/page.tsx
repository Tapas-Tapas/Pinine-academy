'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BookCover } from '@/components/pa/BookCover';
import { BookShelf } from '@/components/pa/BookShelf';
import { Countdown, ExamBadge, ExamCard, useExamAction } from '@/components/pa/exam';
import { NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { Kicker } from '@/components/pa/Section';
import { StatsBand } from '@/components/pa/StatsBand';
import { PublicWeek, STREAMS, TopperAvatar, sundayLabel } from '@/components/pa/toppers';
import { useBooks, useExams, useHomeNotice, useHomeStats, useNotices, usePYQs, useWeeklyToppers } from '@/lib/data';
import { Exam, Notice, dayMonth, examMeta, fmtDuration, noticeType } from '@/lib/pinene';
import { useAuth } from '@/lib/AuthContext';
import { pickHeroExam } from '@/lib/heroExam';
import { cn } from '@/lib/utils';

const PREPARING = ['JEE Main', 'JEE Advanced', 'NEET', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];

export default function HomePage() {
  const { items: exams } = useExams();
  const { items: pyqs } = usePYQs();
  const { items: books } = useBooks();
  const { items: notices } = useNotices();
  const { notice: poster } = useHomeNotice();
  const { items: stats, loading: statsLoading } = useHomeStats();
  const { latest: topWeek, loading: toppersLoading } = useWeeklyToppers();
  const action = useExamAction();
  const { isLoadingAuth } = useAuth();
  const [prep, setPrep] = useState('JEE Main');
  const [tab, setTab] = useState<'live' | 'pyq' | 'done'>('live');

  // Live test the student can join first, else the next one they can register for (see lib/heroExam.ts).
  const featured: Exam | undefined = pickHeroExam(
    exams,
    (e) => action.isRegistered(e.id) || action.state.attempt(e.id)?.status === 'in_progress',
    isLoadingAuth || action.state.loading,
  );

  const tabExams = useMemo(() => {
    if (tab === 'pyq') return pyqs.slice(0, 3);
    if (tab === 'done') return exams.filter((e) => e.current_status === 'COMPLETED').slice(0, 3);
    const live = exams.filter((e) => e.current_status === 'ONGOING');
    const up = exams.filter((e) => e.current_status === 'UPCOMING');
    return [...live, ...up, ...pyqs].slice(0, 3);
  }, [tab, exams, pyqs]);

  return (
    <>
      {/* ---------------- Hero ---------------- */}
      <section className="bg-teal-soft">
        <div className="container grid grid-cols-[minmax(0,1fr)] gap-8 pb-10 pt-8 md:gap-10 md:pb-14 md:pt-12 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <Kicker className="bg-white">Foundation · IIT-JEE · NEET</Kicker>
          <h1 className="mt-4 font-display text-[38px] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[52px] lg:text-[60px]">
            From the right books
            <span className="block text-teal">to real exam success!</span>
          </h1>
          <p className="mt-5 max-w-[470px] text-[15px] leading-relaxed text-slate md:text-base">
            Exam-focused publications for Classes 9–12, plus timed mock tests and previous-year papers in the exact NTA computer-based
            format, with instant results and topic-wise analysis.
          </p>
          <div className="mt-7 flex flex-col items-start gap-3 sm:flex-row">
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
          {featured ? <FeaturedTest exam={featured} onRegister={() => action.go(featured)} label={action.label(featured)} /> : <NoLiveTest />}
          {poster ? (
            <NoticePoster notice={poster} className="mt-4" />
          ) : (
            <div className="mt-6 hidden items-end justify-center gap-3 md:flex" aria-hidden>
              <HeroBook title="Mastering Physics" tone="ink" label="Pinene · Class 11" delay={0} />
              <HeroBook title="Ace Biology" tone="teal" label="Pinene · NEET" delay={120} tall />
              <HeroBook title="JEE Maths" tone="mustard" label="Pinene · JEE" delay={240} />
            </div>
          )}
        </div>
        </div>
      </section>

      {/* ---------------- Stats band ---------------- */}
      <StatsBand items={stats} loading={statsLoading} />

      {/* ---------------- Mock tests ---------------- */}
      <section className="bg-brand-blue-soft">
        <div className="container py-9 md:py-12">
        <Kicker className="bg-white text-brand-blue">Mock tests</Kicker>
        <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h2 className="font-display text-[28px] font-bold leading-tight md:text-[34px]">Practise in the real exam interface</h2>
          <div className="seg self-start bg-white/70" role="tablist">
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
        </div>
        {!tabExams.length && <NoTestsHere tab={tab} className="mt-6 md:mt-7" />}
        {/* mobile compact list */}
        <ul className={cn('pa-card mt-6 divide-y divide-line md:hidden', !tabExams.length && 'hidden')}>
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
        </div>
      </section>

      {/* ---------------- Books ---------------- */}
      {books.length > 0 && (
        <section className="container py-9 md:py-12">
          <BookShelf
            books={books.filter((b) => b.inStock !== false).slice(0, 8)}
            title={
              <>
                <Kicker tone="mustard">Publications</Kicker>
                <h2 className="mt-3 font-display text-[28px] font-bold leading-tight md:text-[34px]">Books for every class and exam</h2>
              </>
            }
          />
        </section>
      )}

      {/* ---------------- Analysis band ---------------- */}
      <section className={cn('container pb-9 md:pb-12', !books.length && 'pt-9 md:pt-12')}>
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
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold text-ink/60">Sample result</p>
                <p className="font-display font-semibold">Mock Test 04</p>
              </div>
              <p className="num shrink-0 whitespace-nowrap font-display font-semibold">212 / 300</p>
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
      <section className={cn('container grid gap-5 pb-12 md:pb-16', (toppersLoading || topWeek) && 'md:grid-cols-2')}>
        <div className="pa-card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Notice board</h2>
            <Link href="/notices" className="text-sm font-semibold text-teal">
              View all →
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {notices.slice(0, 4).map((n) => {
              const { day, month } = dayMonth(n.publish_date);
              const t = noticeType(n.category);
              return (
                <li key={n.id}>
                  <Link href={`/notices#n${n.id}`} className="flex items-center gap-3.5 py-3 hover:text-teal">
                    <span className="grid h-11 w-11 shrink-0 place-content-center rounded-xl bg-teal-soft text-center leading-none text-teal">
                      <span className="block font-display text-lg font-semibold">{day}</span>
                      <span className="text-[10px] font-semibold">{month}</span>
                    </span>
                    <span className="flex-1 text-[14px]">{n.title}</span>
                    <span className={cn('tag uppercase', t.cls)}>{t.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        {(toppersLoading || topWeek) && <ToppersCard week={topWeek} loading={toppersLoading} />}
      </section>
      {action.dialog}
    </>
  );
}

/** The two 1st places (JEE and NEET) from the latest published Sunday test. */
function ToppersCard({ week, loading }: { week: PublicWeek | null; loading: boolean }) {
  return (
    <div className="flex flex-col rounded-2xl bg-ink p-6 text-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Sunday test toppers</h2>
          <p className="mt-1 text-sm text-white/60">{week ? `Test on ${sundayLabel(week.test_date, false)}` : 'This week\u2019s 1st places'}</p>
        </div>
        <Link href="/toppers" className="shrink-0 text-sm font-semibold text-brand-light">
          See the top 3 →
        </Link>
      </div>
      <ul className="mt-5 grid flex-1 gap-3 sm:grid-cols-2" aria-busy={loading || undefined}>
        {loading || !week
          ? [0, 1].map((i) => <li key={i} className="h-[148px] animate-pulse rounded-xl bg-white/5 motion-reduce:animate-none" />)
          : STREAMS.map((s) => {
              const t = week[s.key].find((x) => x.place === 1);
              return (
                <li key={s.key} className="flex flex-col items-center rounded-xl bg-white/5 px-3 py-5 text-center">
                  {t ? (
                    <>
                      <TopperAvatar name={t.name} photo={t.photo_url} size={72} className="ring-4 ring-mustard" />
                      <p className="mt-3 w-full break-words font-semibold leading-tight">{t.name}</p>
                    </>
                  ) : (
                    <p className="my-auto text-sm text-white/55">No topper this week</p>
                  )}
                  <p className="mt-1 text-[13px] text-white/60">{s.label} 1st place</p>
                </li>
              );
            })}
      </ul>
    </div>
  );
}

/** The mock tests block when the chosen tab has nothing to show. */
function NoTestsHere({ tab, className }: { tab: 'live' | 'pyq' | 'done'; className?: string }) {
  const text = {
    live: ['No live or upcoming tests right now', 'New tests are announced on the notice board. Practise with previous-year papers meanwhile.'],
    pyq: ['No previous-year papers yet', 'Papers are added here as they are published.'],
    done: ['You haven\u2019t finished a test yet', 'Tests you complete show up here with your score.'],
  }[tab];
  return (
    <div className={cn('pa-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6', className)}>
      <div>
        <p className="font-display text-lg font-semibold">{text[0]}</p>
        <p className="mt-1 max-w-[520px] text-[14px] leading-relaxed text-slate">{text[1]}</p>
      </div>
      <Link href={tab === 'pyq' ? '/examinations' : '/examinations?tab=pyq'} className="btn btn-ink shrink-0 self-start sm:self-auto">
        {tab === 'pyq' ? 'See all tests' : 'Open PYQ papers'}
      </Link>
    </div>
  );
}

/** Shown in the hero when no live or upcoming test is set. */
function NoLiveTest() {
  return (
    <div className="pa-card relative z-10 p-5 shadow-pop md:p-6">
      <h2 className="font-display text-xl font-semibold">No live test scheduled right now</h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-slate">
        Practise with previous-year papers while you wait. New tests are announced on the notice board.
      </p>
      <Link href="/examinations?tab=pyq" className="btn btn-teal btn-lg mt-4">
        Open PYQ papers
      </Link>
    </div>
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
      {label === NEEDS_ACCESS ? (
        <NeedsAccess size="lg" className="mt-4 w-full" />
      ) : (
        <button onClick={onRegister} className="btn btn-teal btn-lg mt-4 w-full">
          {label === 'Register' ? 'Register for this test' : label}
        </button>
      )}
    </div>
  );
}

/** The poster an admin chose for the home page, from a published notice. */
function NoticePoster({ notice, className }: { notice: Notice; className?: string }) {
  const t = noticeType(notice.category);
  return (
    <Link
      href={`/notices/${notice.id}`}
      className={cn('pa-card group block overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal', className)}
    >
      <div className="bg-paper-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={notice.image_url} alt={notice.title} className="aspect-[16/9] w-full object-contain" loading="eager" />
      </div>
      <div className="flex items-center gap-3 border-t border-line px-4 py-3">
        <span className={cn('tag shrink-0', t.cls)}>{t.label}</span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{notice.title}</span>
        <span className="shrink-0 text-[13px] font-semibold text-teal group-hover:underline">Read notice</span>
      </div>
    </Link>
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

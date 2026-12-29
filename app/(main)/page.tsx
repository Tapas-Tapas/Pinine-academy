'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Countdown, useExamAction } from '@/components/pa/exam';
import { NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { BookCover } from '@/components/pa/BookCover';
import { Swoosh } from '@/components/pa/h5';
import { useBooks, useExams, usePYQs } from '@/lib/data';
import { bookHref, Exam, examMeta, fmtDuration, fmtTime, fmtDay } from '@/lib/pinene';
import { useAuth } from '@/lib/AuthContext';
import { pickHeroExam } from '@/lib/heroExam';
import { cn } from '@/lib/utils';

/*
 * Home concept 4, built to the design's own measurements.
 * Phone up to 600 px, tablet 601–1240 px, desktop from 1241 px; content up to 1440 px wide.
 */
const WRAP = 'mx-auto w-full max-w-[1440px] px-4 min-[601px]:px-[26px] min-[1241px]:px-[34px]';

/** Entrance delay in ms for the .pa-in / .pa-rise / .pa-pop animations (see globals.css). */
const d = (ms: number) => ({ '--d': ms }) as CSSProperties;

/**
 * Marks .pa-reveal and .pa-stagger blocks with data-in as they scroll into view.
 * Blocks already on screen are marked before <body data-motion> is set, so nothing visible ever blinks.
 */
function useReveal() {
  useLayoutEffect(() => {
    const pending = new Set(document.querySelectorAll<HTMLElement>('.pa-reveal, .pa-stagger'));
    // A plain scroll check (9 blocks) rather than IntersectionObserver: it can never leave a block hidden.
    const check = (edge: number) => {
      pending.forEach((el) => {
        if (el.getBoundingClientRect().top >= edge) return;
        el.setAttribute('data-in', '');
        pending.delete(el);
      });
      if (!pending.size) stop();
    };
    const onScroll = () => check(window.innerHeight * 0.92);
    const stop = () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
    check(window.innerHeight);
    document.body.setAttribute('data-motion', '');
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      stop();
      document.body.removeAttribute('data-motion');
    };
  }, []);
}

/** One-time picture motion when the exam cards first appear: the rocket lifts, the stethoscope swings, the books settle. */
const PATH_MOTION = ['pa-launch', 'pa-swing', 'pa-settle'];

const ATOM =
  'M50 45a5 5 0 1 0 0 10 5 5 0 0 0 0-10M50 32c26 0 44 8 44 18S76 68 50 68 6 60 6 50s18-18 44-18M66 41c13 22 16 44 8 48S47 81 34 59 18 15 26 11s27 8 40 30M66 59C53 81 34 93 26 89s-5-26 8-48S66 7 74 11s5 26-8 48';
const FLASK = 'M38 10h24M43 10v30L18 82c-3 6 0 10 6 10h52c6 0 9-4 6-10L57 40V10M29 64h42M42 78h.1M56 74h.1';

/* The design's four icons: filled shape first, outline second. */
const FEATURES = [
  { t: 'Real Exam Format', s: 'Timer, sections and palette like NTA tests', fill: 'M7 3h10v6a5 5 0 0 1-10 0z', line: 'M7 5H3c0 4 1.5 6 4.5 6M17 5h4c0 4-1.5 6-4.5 6M12 14v4M8 21h8M9 18h6v3H9z' },
  { t: 'Rank After Every Test', s: 'Know where you stand among all students', fill: 'M4 21v-5h3v5zM10.5 21v-8h3v8zM17 21V10h3v11z', line: 'M3 11l6-5 4 2 7-6M16 2h4v4' },
  { t: 'Books for Each Chapter', s: 'Written for the current syllabus', fill: 'M11 6C9 4.5 6 4 2 4v14c4 0 7 .5 9 2zM13 6c2-1.5 5-2 9-2v14c-4 0-7 .5-9 2z' },
  { t: 'Delivered Across India', s: 'Order on WhatsApp, pay after we confirm', fill: 'M1 5h13v11H1zM15.5 9H20l3 4v3h-7.5z', wheels: true },
];

const PREPARING = [
  { label: 'JEE Main', type: 'JEE Main' },
  { label: 'JEE Advanced', type: 'JEE Advanced' },
  { label: 'NEET', type: 'NEET' },
  { label: 'Class 10 Boards', type: 'Class 10' },
  { label: 'Class 12 Boards', type: 'Class 12' },
  { label: 'Class 9 / 11', type: 'Class 9' },
];

const PATHS = [
  {
    t: 'JEE Main & Advanced',
    who: 'Class 11, 12 and Droppers',
    head: 'linear-gradient(100deg,#0A1B78,#0B49D8)',
    body: 'linear-gradient(110deg,#F1F6FF 40%,#BCD8FF)',
    edge: '#7FA9F2',
    pill: '#0B63DE',
    tick: '#0B63DE',
    img: '/home/jee.jpg',
    imgClass:
      'top-0 h-full w-[112px] object-cover [mask-image:linear-gradient(90deg,transparent,#000_34%)] min-[601px]:w-[260px] min-[601px]:object-[50%_40%] min-[1241px]:w-[138px] min-[1241px]:object-center',
    points: ['Physics, Chemistry and Maths books', 'Full mock tests with 300-mark pattern', 'JEE Main papers from 2019 onwards'],
    tests: '/examinations?type=JEE%20Main',
    books: '/books?cls=11&goal=jee#pick',
  },
  {
    t: 'NEET',
    who: 'Class 11, 12 and Droppers',
    head: 'linear-gradient(100deg,#07632F,#1FA35C)',
    body: 'linear-gradient(110deg,#EEFBF0 40%,#B9ECC6)',
    edge: '#8ED7A5',
    pill: '#0B8241',
    tick: '#0E8A43',
    img: '/home/neet.webp',
    imgClass: '-right-3.5 top-5 h-[176px] w-auto min-[601px]:right-[30px] min-[601px]:top-6 min-[601px]:h-[208px] min-[1241px]:right-0 min-[1241px]:h-[204px]',
    points: ['Biology, Physics and Chemistry books', 'Full mock tests with 720-mark pattern', 'NEET papers from 2019 onwards'],
    tests: '/examinations?type=NEET',
    books: '/books?cls=11&goal=neet#pick',
  },
  {
    t: 'School Boards',
    who: 'Class 9 to 12',
    head: 'linear-gradient(100deg,#D45500,#FFA41A)',
    body: 'linear-gradient(110deg,#FFF4E6 40%,#FFD9A6)',
    edge: '#F5BE7C',
    pill: '#A34100',
    tick: '#B4520A',
    img: '/home/boards.webp',
    imgClass: 'top-16 h-[104px] w-auto min-[601px]:top-11 min-[601px]:h-[164px] min-[1241px]:h-[142px]',
    points: ['Chapter-wise books for every subject', 'Sample papers in board pattern', 'Previous board papers with solutions'],
    tests: '/examinations?type=Class%2010',
    books: '/books?cls=10#pick',
  },
];

const Arrow = ({ className }: { className?: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn('pa-arrow shrink-0', className)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** "Start test" → "Start Test", the design's button style. */
const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** "Closes Today, 9:00 PM" or "Sun, 27 Dec • 2:00 PM". */
function when(e: Exam) {
  const start = new Date(e.start_datetime);
  const end = new Date(e.end_datetime);
  const day = (d: Date) => fmtDay(d).replace(/^(\w+)/, '$1,');
  if (e.current_status === 'ONGOING') return `Closes ${end.toDateString() === new Date().toDateString() ? 'Today' : day(end)}, ${fmtTime(end)}`;
  return `${day(start)} • ${fmtTime(start)}`;
}

/** "3 hours", as the live card says it. */
function hoursLong(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h && !m ? `${h} hour${h > 1 ? 's' : ''}` : fmtDuration(min);
}

export default function HomePage() {
  const { items: exams } = useExams();
  const { items: pyqs } = usePYQs();
  const action = useExamAction();
  const { isLoadingAuth } = useAuth();
  useReveal();

  // Live test the student can join first, else the next one they can register for (see lib/heroExam.ts).
  const featured: Exam | undefined = pickHeroExam(
    exams,
    (e) => action.isRegistered(e.id) || action.state.attempt(e.id)?.status === 'in_progress',
    isLoadingAuth || action.state.loading,
  );

  // This week: live first, then upcoming, then a previous-year paper to fill three columns.
  const week = useMemo(() => {
    const live = exams.filter((e) => e.current_status === 'ONGOING');
    const up = exams.filter((e) => e.current_status === 'UPCOMING');
    return [...live, ...up, ...pyqs].slice(0, 3);
  }, [exams, pyqs]);

  const card = featured ? <FeaturedTest exam={featured} onRegister={() => action.go(featured)} label={action.label(featured)} /> : <NoLiveTest />;

  return (
    <div className="bg-[#FCFCFF] font-tight text-[16px] leading-[1.45] text-h5-text">
      {/* ---------------- Hero ---------------- */}
      <section
        aria-label="Welcome"
        className="relative overflow-hidden border-b-[3px] border-h5-yellow min-[601px]:border-b-0 min-[601px]:after:absolute min-[601px]:after:inset-x-0 min-[601px]:after:bottom-0 min-[601px]:after:z-[3] min-[601px]:after:h-[77px] min-[601px]:after:border-t-[3px] min-[601px]:after:border-h5-yellow min-[601px]:after:bg-[#FCFCFF] min-[601px]:after:content-[''] min-[1241px]:h-[512px] min-[1241px]:border-b-[3px] min-[1241px]:after:hidden"
        style={{ background: 'linear-gradient(100deg,#EAF5FF 0,#CBE6FF 34%,#8CC6FB 62%,#5AA9F6 100%)' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/crowd.svg" alt="" aria-hidden className="pa-fade pointer-events-none absolute bottom-0 right-0 h-1/2 w-full object-cover object-right-bottom opacity-50 min-[601px]:h-[56%] min-[601px]:w-[48%]" />
        <div className={cn(WRAP, 'relative min-[601px]:h-[664px] min-[1241px]:h-full')}>
          <svg className="pa-spin pointer-events-none absolute left-[548px] top-[22px] hidden opacity-55 min-[1241px]:block" width="84" height="84" viewBox="0 0 100 100" fill="none" stroke="#5AA5EE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={ATOM} />
          </svg>
          <svg className="pa-bob pointer-events-none absolute left-[1096px] top-10 hidden opacity-55 min-[1241px]:block" width="58" height="58" viewBox="0 0 100 100" fill="none" stroke="#5AA5EE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={FLASK} />
          </svg>

          <div className="relative z-[3] pt-[22px] min-[601px]:w-[520px] min-[601px]:pt-[46px] min-[1241px]:w-[560px] min-[1241px]:pt-[58px]">
            <span style={d(60)} className="pa-in inline-block rounded-[10px] bg-h5-yellow px-3 py-1.5 text-[15px] font-bold min-[601px]:px-4 min-[601px]:py-[7px] min-[601px]:text-[17px]">
              9–12 (Foundation) • IIT-JEE • NEET
            </span>
            <h1 className="mt-3 text-[35px] leading-[1.18] min-[601px]:mt-3.5 min-[601px]:whitespace-nowrap min-[601px]:text-[51px] min-[601px]:leading-[1.17]">
              <span style={d(140)} className="pa-in block">
                Build Strong Concepts.
              </span>
              <span style={d(230)} className="pa-in block text-h5-green">
                Master Every Test.
              </span>
              <span style={d(320)} className="pa-in block">
                Achieve Your Dream!
              </span>
            </h1>
            <Swoosh className="pa-wipe ml-[48%] mt-0.5" style={d(520)} />
            <p style={d(420)} className="pa-in mt-3.5 text-[17px] font-medium leading-[1.55] min-[601px]:mt-5 min-[601px]:max-w-[370px] min-[601px]:text-[18.5px] min-[1241px]:max-w-[450px]">
              Expert-curated books, timed mock tests and <span className="whitespace-nowrap">previous-year</span> papers to help you excel in JEE, NEET and Board Exams.
            </p>
            <div style={d(500)} className="pa-in mt-[18px] flex gap-2.5 min-[601px]:mt-6 min-[601px]:gap-4">
              <Link href="/examinations" className="pa-nudge h5-btn flex-1 gap-[7px] px-2 text-[15.5px] min-[601px]:flex-none min-[601px]:gap-[9px] min-[601px]:px-5 min-[601px]:text-[16px]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C6 8 7 2 10 3c2 .7 2 5 2 5s0-4.3 2-5c3-1 4 5-2 5" />
                </svg>
                Try a Free Mock Test
              </Link>
              <Link href="/books" className="h5-btn h5-btn-white flex-1 gap-[7px] px-2 text-[15.5px] min-[601px]:flex-none min-[601px]:gap-[9px] min-[601px]:px-5 min-[601px]:text-[16px]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
                </svg>
                Browse Books
              </Link>
            </div>
          </div>

          <span className="pa-note absolute right-9 top-[26px] z-[2] hidden -rotate-[8deg] font-hand text-[24px] font-bold leading-[1.35] text-[#0B3FA8] min-[601px]:block min-[1241px]:left-[856px] min-[1241px]:right-auto min-[1241px]:top-[30px] min-[1241px]:text-[29px]">
            Dream Big...
            <br />
            Prepare Well...
            <Swoosh className="pa-wipe ml-[60px]" width={130} style={d(1150)} />
          </span>
          <Image
            src="/home/students.webp"
            alt="Two smiling students in Pinene Academy T-shirts holding books"
            width={2570}
            height={2058}
            priority
            sizes="(min-width: 1241px) 560px, (min-width: 601px) 470px, 350px"
            style={d(180)}
            className="pa-rise relative z-[2] mx-auto mt-3.5 block h-[280px] w-[350px] min-[601px]:absolute min-[601px]:bottom-[74px] min-[601px]:right-[-6px] min-[601px]:mt-0 min-[601px]:h-[376px] min-[601px]:w-[470px] min-[1241px]:bottom-0 min-[1241px]:left-[498px] min-[1241px]:right-auto min-[1241px]:h-[448px] min-[1241px]:w-[560px]"
          />
          <div style={d(560)} className="pa-pop absolute right-[22px] top-[124px] z-[4] hidden w-[404px] min-[1241px]:block">{card}</div>
        </div>
      </section>
      <div style={d(560)} className="pa-pop relative z-[5] -mt-[34px] px-4 min-[601px]:-mt-[116px] min-[601px]:px-[26px] min-[1241px]:hidden">{card}</div>

      <div className={WRAP}>
        {/* ---------------- Books ---------------- */}
        <section aria-label="Books" className="grid grid-cols-[minmax(0,1fr)] gap-[18px] pt-5 min-[1241px]:grid-cols-[232px_minmax(0,1fr)] min-[1241px]:gap-6">
          <div className="pa-reveal flex flex-col justify-center gap-1.5 rounded-2xl bg-[#F2F4FC] px-4 py-[18px] min-[601px]:px-[22px] min-[1241px]:gap-3 min-[1241px]:px-[18px] min-[1241px]:py-[22px]">
            <h2 className="text-[26px] leading-[1.14] min-[601px]:text-[27px]">Exam-Focused Books for Classes 9–12</h2>
            <p className="text-[18px] font-medium leading-[1.4]">Make every concept clear and practice with confidence.</p>
          </div>
          <BookRow />
        </section>

        {/* ---------------- Why Pinene ---------------- */}
        <section aria-label="Why Pinene Academy" className="pa-stagger mt-3 grid grid-cols-2 gap-y-[18px] rounded-2xl border border-h5-line bg-h5-ice py-4 min-[601px]:mt-[26px] min-[601px]:gap-y-5 min-[601px]:py-5 min-[1241px]:grid-cols-4">
          {FEATURES.map((f, i) => (
            <div
              key={f.t}
              className={cn(
                'group flex flex-col items-start gap-2 pl-4 pr-3 min-[601px]:flex-row min-[601px]:items-center min-[601px]:gap-[18px] min-[601px]:py-0.5 min-[601px]:pl-7 min-[601px]:pr-[22px]',
                i % 2 === 1 && 'border-l-2 border-[#B4C6EC]',
                i === 2 && 'min-[1241px]:border-l-2 min-[1241px]:border-[#B4C6EC]'
              )}
            >
              <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ "--i": i } as CSSProperties} className="pa-icon shrink-0 text-[#0B45B0] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110">
                <path fill="currentColor" d={f.fill} />
                {f.line && <path d={f.line} />}
                {f.wheels && (
                  <>
                    <circle cx="6" cy="18" r="2.3" fill="#E9EFFD" />
                    <circle cx="18" cy="18" r="2.3" fill="#E9EFFD" />
                  </>
                )}
              </svg>
              <span>
                <strong className="block text-[16.5px] leading-[1.25] min-[601px]:text-[18px] min-[601px]:leading-[1.45]">{f.t}</strong>
                <span className="mt-0.5 block text-[15px] leading-[1.35] text-[#28356B] min-[601px]:text-[15.5px] min-[601px]:leading-[1.45]">{f.s}</span>
              </span>
            </div>
          ))}
        </section>

        {/* ---------------- I'm preparing for ---------------- */}
        <section aria-labelledby="prep-title" className="pa-reveal mt-[34px] min-[1241px]:flex min-[1241px]:items-center min-[1241px]:gap-8">
          <div>
            <h2 id="prep-title" className="whitespace-nowrap text-[29px] min-[601px]:text-[34px]">
              I’m preparing for
            </h2>
            <Swoosh className="pa-wipe ml-[26px]" width={200} style={d(250)} />
          </div>
          <div className="pa-stagger mt-[18px] flex flex-1 flex-wrap gap-2.5 min-[601px]:gap-3 min-[1241px]:mt-0 min-[1241px]:justify-between">
            {PREPARING.map((p) => (
              <Link
                key={p.label}
                href={`/examinations?type=${encodeURIComponent(p.type)}`}
                className="inline-flex min-h-12 flex-[1_1_45%] items-center gap-2.5 whitespace-nowrap rounded-[14px] border border-[#C6D4F4] bg-[#EFF3FE] px-3 text-[16px] font-semibold shadow-[0_3px_6px_-2px_rgba(11,27,90,.2)] transition-[background-color,color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:bg-h5-navy hover:text-white hover:shadow-[0_8px_14px_-6px_rgba(11,27,90,.45)] active:scale-[.97] min-[601px]:flex-[1_1_30%] min-[601px]:px-3.5 min-[1241px]:flex-[1_1_auto] min-[1241px]:justify-center"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
                  <path fill="currentColor" d="M12 3 1 8.5l11 5.5 9-4.5V16h2V8.5zM5 12.3V16c0 2 3.5 3.5 7 3.5s7-1.5 7-3.5v-3.7l-7 3.5z" />
                </svg>
                {p.label}
              </Link>
            ))}
          </div>
        </section>

        {/* ---------------- Pick your exam ---------------- */}
        <section aria-labelledby="paths-title" className="mt-9">
          <div className="pa-reveal text-center">
            <h2
              id="paths-title"
              className="pa-lines flex items-center justify-center gap-3 text-[26px] leading-[1.15] before:h-[3px] before:w-[26px] before:shrink before:rounded before:bg-h5-yellow before:content-[''] after:h-[3px] after:w-[26px] after:shrink after:rounded after:bg-h5-yellow after:content-[''] min-[601px]:gap-3.5 min-[601px]:text-[28px] min-[601px]:before:w-[50px] min-[601px]:after:w-[50px] min-[1241px]:gap-6 min-[1241px]:text-[31px] min-[1241px]:before:w-20 min-[1241px]:after:w-20"
            >
              Pick your Exam. We’ll show you where to Start.
            </h2>
            <p className="mt-1 text-[16px] font-medium min-[601px]:text-[17px]">Each path has its own books, full mock tests and previous-year papers.</p>
          </div>
          <div className="pa-stagger mt-5 grid grid-cols-[minmax(0,1fr)] gap-[18px] min-[1241px]:grid-cols-3 min-[1241px]:gap-6">
            {PATHS.map((p, i) => (
              <article key={p.t} className="group relative overflow-hidden rounded-[18px] border shadow-[0_8px_18px_-10px_rgba(11,27,90,.5)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_20px_32px_-16px_rgba(11,27,90,.55)]" style={{ background: p.body, borderColor: p.edge }}>
                <Image src={p.img} alt="" width={400} height={400} className={cn('pointer-events-none absolute right-0 z-[1] transition-transform duration-500 group-hover:scale-105', PATH_MOTION[i], p.imgClass)} />
                <div className="relative px-4 py-3.5 text-white min-[601px]:px-5" style={{ background: p.head }}>
                  <span className="inline-block rounded-full px-3 py-[3px] text-[15px] font-semibold" style={{ background: p.pill }}>
                    {p.who}
                  </span>
                  <h3 className="mt-1.5 text-[25px] text-white min-[601px]:text-[27px]">{p.t}</h3>
                </div>
                <div className="relative z-[2] px-4 pb-4 pt-3.5 min-[601px]:px-5 min-[601px]:pb-[18px] min-[601px]:pt-4">
                  <ul>
                    {p.points.map((pt) => (
                      <li key={pt} className="flex max-w-[248px] items-start gap-[9px] py-1 text-[16px] font-medium leading-[1.35] min-[601px]:max-w-none min-[601px]:items-center min-[601px]:py-[3px] min-[601px]:leading-[1.45]">
                        <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" className="mt-px shrink-0 min-[601px]:mt-0">
                          <circle cx="12" cy="12" r="11" fill={p.tick} />
                          <path d="m7 12.5 3.5 3.5L17 9" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {pt}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex gap-3.5">
                    <Link href={p.tests} className="h5-btn min-h-[46px] gap-[9px] px-[17px]" aria-label={`See ${p.t} tests`}>
                      See Tests <Arrow />
                    </Link>
                    <Link href={p.books} className="h5-btn h5-btn-white min-h-[46px] gap-[9px] px-[17px]" aria-label={`See ${p.t} books`}>
                      See Books <Arrow />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ---------------- This week + after every test ---------------- */}
        <section className="pa-stagger mt-7 grid grid-cols-[minmax(0,1fr)] gap-6 min-[1241px]:grid-cols-[minmax(0,1.93fr)_minmax(0,1fr)]">
          <div className="rounded-[18px] border border-[#DDE5F8] bg-white pb-5 pt-4 shadow-[0_8px_20px_-14px_rgba(11,27,90,.6)]">
            <div className="flex flex-wrap items-center justify-between gap-0.5 border-b border-[#DDE5F8] px-4 pb-2.5 min-[601px]:flex-nowrap min-[601px]:gap-3 min-[601px]:px-5 min-[601px]:pb-3">
              <h2 className="w-full text-[28px] min-[601px]:w-auto min-[601px]:text-[30px]">This Week’s Mock Tests</h2>
              <Link href="/examinations" className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap font-bold">
                <span className="rounded-lg bg-[#FFD24A] px-[11px] py-1">All Tests &amp; PYQ Papers</span>
                <Arrow className="text-[#D95B00]" />
              </Link>
            </div>
            {week.length ? (
              <div className="pa-cols grid grid-cols-[minmax(0,1fr)] min-[601px]:grid-cols-3 min-[601px]:pt-4">
                {week.map((e, i) => (
                  <WeekTest key={e.id} exam={e} first={i === 0} label={action.label(e)} onAction={() => action.go(e)} />
                ))}
              </div>
            ) : (
              <div className="px-4 pt-5 min-[601px]:px-5">
                <p className="text-[17px] font-semibold">No tests this week yet</p>
                <p className="mt-1 text-[16px] text-[#28356B]">New tests are announced on the notice board. Practise with a previous-year paper meanwhile.</p>
                <Link href="/examinations?tab=pyq" className="h5-btn h5-btn-green mt-4 min-h-[46px]">
                  Open PYQ Papers
                </Link>
              </div>
            )}
          </div>

          <div className="relative flex min-h-[270px] flex-col items-start overflow-hidden rounded-[18px] px-[18px] py-5 min-[601px]:min-h-0 min-[601px]:px-[26px] min-[601px]:py-[22px]" style={{ background: 'linear-gradient(120deg,#0A1652,#0C2A9A)' }}>
            <h2 className="text-[26px] text-[#FFD21A]">After Every Test</h2>
            <p className="mb-[18px] mt-4 max-w-[200px] font-['Comic_Sans_MS','Comic_Sans',var(--font-kalam),cursive] text-[24px] font-bold leading-[1.3] text-white min-[601px]:max-w-[420px] min-[601px]:text-[26px] min-[1241px]:max-w-[240px]">
              Every test ends with a plan, not just a score
            </p>
            <Clipboard />
            <Link href="/examinations" className="h5-btn h5-btn-yellow relative z-[1] mt-auto gap-[9px]">
              Know More <Arrow />
            </Link>
          </div>
        </section>
      </div>
      {action.dialog}
    </div>
  );
}

const COVER = 'h-[218px] w-[164px] min-[601px]:h-[214px] min-[601px]:w-[160px] min-[1241px]:h-64 min-[1241px]:w-[192px]';

/**
 * Our books as a sideways row of covers (no class labels): swipe on a phone, arrow buttons on bigger
 * screens. "Explore Books" waits at the end of the row. Covers keep their space while loading.
 */
function BookRow() {
  const { items, loading } = useBooks();
  // Covers here leave the class off, so the Class 11 and 12 books of a subject would look the same: one per subject.
  const books = useMemo(() => {
    const seen = new Set<string>();
    return items.filter((b) => {
      const key = (b.subject || b.title).trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [items]);
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = row.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    // Swapping the loading boxes for covers makes the browser re-snap to the last item: start at the first book.
    // The browser can re-snap one frame later, so reset again on the next frame.
    const toStart = () => {
      if (row.current) row.current.scrollLeft = 0;
      update();
    };
    toStart();
    const frame = requestAnimationFrame(toStart);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
    };
  }, [update, books.length]);

  const move = (dir: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: smooth ? 'smooth' : 'auto' });
  };

  const arrowBtn =
    'absolute top-1/2 z-[2] hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-h5-navy shadow-[0_6px_16px_-6px_rgba(11,27,90,.55)] transition-[opacity,transform] duration-200 hover:scale-105 active:scale-95 disabled:pointer-events-none disabled:opacity-0 min-[601px]:grid';

  return (
    <div className="relative min-w-0">
      <div
        ref={row}
        onScroll={update}
        className="pa-stagger -mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto scroll-px-4 px-4 pb-3.5 pt-1 [scrollbar-width:none] min-[601px]:mx-0 min-[601px]:scroll-px-0 min-[601px]:px-0 min-[1241px]:gap-[22px] [&::-webkit-scrollbar]:hidden"
      >
        {loading && !books.length
          ? Array.from({ length: 6 }, (_, i) => <span key={i} aria-hidden className={cn(COVER, 'shrink-0 animate-pulse rounded-[4px_10px_10px_4px] bg-h5-ice')} />)
          : books.map((b) => (
              <Link key={b.id} href={bookHref(b)} aria-label={b.title} className="group shrink-0 snap-start rounded-[4px_10px_10px_4px]">
                <BookCover book={b} plain className={cn(COVER, 'max-w-none rounded-[4px_10px_10px_4px] transition-transform duration-300 group-hover:-translate-y-1.5')} />
              </Link>
            ))}
        <div className="flex shrink-0 snap-end items-center pl-1 pr-1">
          <Link href="/books" className="h5-btn h5-btn-yellow gap-[9px]">
            Explore Books <Arrow />
          </Link>
        </div>
      </div>
      <button type="button" className={cn(arrowBtn, 'left-2')} onClick={() => move(-1)} disabled={edge.start} aria-label="Show previous books">
        <Arrow className="rotate-180" />
      </button>
      <button type="button" className={cn(arrowBtn, 'right-2')} onClick={() => move(1)} disabled={edge.end} aria-label="Show more books">
        <Arrow />
      </button>
    </div>
  );
}

/** One column of "This Week's Mock Tests". */
function WeekTest({ exam, first, label, onAction }: { exam: Exam; first: boolean; label: string; onAction: () => void }) {
  const m = examMeta(exam);
  const live = exam.current_status === 'ONGOING';
  const anytime = !!exam.kind;
  const badge =
    exam.kind === 'PYQ'
      ? { text: 'PYQ Paper', cls: 'bg-[#CDF3D0] text-[#0A5A1B]' }
      : exam.kind
        ? { text: 'Practice', cls: 'bg-[#CDF3D0] text-[#0A5A1B]' }
        : live
          ? { text: 'Live Now', cls: 'bg-[#C9F26B] text-[#22420A]' }
          : { text: 'Upcoming', cls: 'bg-[#E6D5FF] text-[#43129C]' };
  return (
    <div className={cn('flex flex-col p-4 min-[601px]:px-[15px] min-[601px]:py-0 min-[1241px]:px-5', !first && 'border-t border-[#CFDBF5] min-[601px]:border-l min-[601px]:border-t-0')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[20px] min-[1241px]:text-[22px]">{m.type}</h3>
        <span className={cn('whitespace-nowrap rounded-full px-3 py-[3px] text-[14.5px] font-bold', badge.cls)}>{badge.text}</span>
      </div>
      <strong className="mt-2 text-[16.5px] leading-[1.35] min-[601px]:mt-3.5">{exam.title}</strong>
      <p className="mt-[3px] text-[15px] font-medium min-[1241px]:text-[15.5px]">
        {m.questions} questions • {fmtDuration(exam.duration_minutes)} • {m.marks} marks
      </p>
      <span className="mb-3.5 mt-2 flex items-center gap-2 font-semibold min-[601px]:mb-4 min-[601px]:mt-3 min-[601px]:min-h-6">
        {anytime ? (
          'Start any Time'
        ) : (
          <>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn('shrink-0', live ? 'text-[#C00B0B]' : 'text-[#C24A00]')}>
              {live ? (
                <>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </>
              ) : (
                <>
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </>
              )}
            </svg>
            <span className={cn(live && 'text-[#B00A0A]')}>{when(exam)}</span>
          </>
        )}
      </span>
      {label === NEEDS_ACCESS ? (
        <NeedsAccess className="mt-auto min-h-[46px]" />
      ) : (
        <button
          type="button"
          onClick={onAction}
          className={cn('h5-btn mt-auto min-h-[46px] gap-[9px]', !anytime && !live ? 'h5-btn-violet' : 'h5-btn-green')}
          aria-label={`${titleCase(label)}: ${exam.title}`}
        >
          {titleCase(label)} <Arrow />
        </button>
      )}
    </div>
  );
}

/** The clipboard and rising bars in the "After Every Test" panel. */
function Clipboard() {
  return (
    <svg className="absolute bottom-3.5 right-2 w-[146px] min-[601px]:bottom-3 min-[601px]:right-10 min-[601px]:w-[180px] min-[1241px]:bottom-4 min-[1241px]:right-3 min-[1241px]:w-[186px]" viewBox="0 0 200 220" aria-hidden="true">
      <g transform="rotate(7 90 100)">
        <rect x="24" y="22" width="122" height="160" rx="12" fill="#2F62C8" />
        <rect x="34" y="36" width="102" height="136" rx="5" fill="#fff" />
        <path fill="#5B84DA" d="M60 14h14a11 11 0 0 1 22 0h14v24H60z" />
        <g fill="none" stroke="#12913A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="m44 70 7 8 13-16M44 104l7 8 13-16M44 138l7 8 13-16" />
        </g>
        <path stroke="#B8C4E0" strokeWidth="7" strokeLinecap="round" d="M76 68h46M76 80h28M76 102h46M76 114h28M76 136h34" />
      </g>
      <g fill="#FFC61A">
        <rect className="pa-bar" x="86" y="184" width="22" height="30" rx="3" />
        <rect className="pa-bar" style={d(90)} x="114" y="164" width="22" height="50" rx="3" />
        <rect className="pa-bar" style={d(180)} x="142" y="140" width="22" height="74" rx="3" />
        <rect className="pa-bar" style={d(270)} x="170" y="112" width="22" height="102" rx="3" />
      </g>
      <path className="pa-line" fill="none" stroke="#FFC61A" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" d="M70 176q46-4 62-34 26-14 50-58M162 88l22-8 4 24" />
    </svg>
  );
}

/** Shown in the hero when no live or upcoming test is set. */
function NoLiveTest() {
  return (
    <div className="rounded-[18px] bg-white p-4 shadow-[0_18px_36px_-12px_rgba(11,27,90,.5)] min-[601px]:p-[18px]">
      <h2 className="text-[23px] min-[601px]:text-[25px]">No Live Test Scheduled Right Now</h2>
      <p className="mt-[5px] text-[16px] font-medium">
        <span className="block font-head text-[19px] font-bold text-h5-green [font-stretch:90%]">Stay Prepared. Stay Ahead!</span>
        New tests coming soon. Meanwhile, practise previous-year papers and stay exam-ready!
      </p>
      <Link href="/examinations?tab=pyq" className="h5-btn h5-btn-green mt-3.5 w-full">
        Open PYQ Papers
      </Link>
    </div>
  );
}

/** The next live test. Desktop: a card in the hero. Tablet: countdown and button on the right. Phone: stacked. */
function FeaturedTest({ exam, onRegister, label }: { exam: Exam; onRegister: () => void; label: string }) {
  const m = examMeta(exam);
  const live = exam.current_status === 'ONGOING';
  const isSunday = new Date(exam.start_datetime).getDay() === 0;
  return (
    <div className="rounded-[18px] bg-white p-4 shadow-[0_18px_36px_-12px_rgba(11,27,90,.5)] min-[601px]:grid min-[601px]:grid-cols-[minmax(0,1fr)_300px] min-[601px]:items-center min-[601px]:gap-x-6 min-[601px]:p-[18px] min-[1241px]:block">
      <div className="flex items-center justify-between gap-2 text-[14px] font-medium max-[1240px]:min-[601px]:flex-wrap max-[1240px]:min-[601px]:justify-start">
        <span className="inline-flex items-center gap-[7px] whitespace-nowrap rounded-full bg-[#D90A0A] px-3 py-[5px] font-bold text-white">
          <i className="pa-ring h-[9px] w-[9px] rounded-full bg-white" />
          {live ? 'Live Now' : isSunday ? 'Live this Sunday' : 'Next Live Test'}
        </span>
        <span>{live ? 'Join before it closes' : 'Registration closes when it starts'}</span>
      </div>
      <h2 className="mt-[13px] text-[23px] min-[601px]:text-[25px]">{exam.title}</h2>
      <p className="mt-[5px] text-[14.5px] font-medium min-[601px]:row-span-2 min-[601px]:self-start min-[1241px]:row-auto">
        {m.subjects.join(', ')}
        <br />
        {m.questions} questions • {m.marks} marks • {hoursLong(exam.duration_minutes)}
      </p>
      <div className="my-3.5 min-[601px]:col-start-2 min-[601px]:row-span-3 min-[601px]:row-start-1 min-[601px]:mb-3 min-[601px]:mt-0 min-[1241px]:my-3.5">
        <Countdown target={live ? exam.end_datetime : exam.start_datetime} look="home" />
      </div>
      <div className="min-[601px]:col-start-2 min-[601px]:row-start-4 min-[1241px]:col-auto min-[1241px]:row-auto">
        {label === NEEDS_ACCESS ? (
          <NeedsAccess size="lg" className="w-full" />
        ) : (
          <button type="button" onClick={onRegister} className="h5-btn h5-btn-green w-full gap-[9px]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 20l1-4L16 5l3 3L8 19z" />
            </svg>
            {label === 'Register' ? 'Register for this Test' : titleCase(label)}
          </button>
        )}
      </div>
    </div>
  );
}

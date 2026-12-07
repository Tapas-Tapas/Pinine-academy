import Link from 'next/link';
import { BookCover } from '@/components/pa/BookCover';

export const metadata = { title: 'About us' };

const AUDIENCES = [
  ['Class 9 and 10', 'Board-focused books for Science, Mathematics and English, aligned with NCERT, with board-pattern practice papers.'],
  ['Class 11 and 12', 'Physics, Chemistry, Mathematics and Biology written to serve both the board exam and competitive preparation.'],
  ['JEE and NEET', 'Problem books, solved previous-year papers and full-length mock tests in the NTA computer-based format.'],
];

const STEPS = [
  ['Study the chapter', 'Theory, solved examples and exercises in the book.'],
  ['Take the online test', 'A timed chapter or full mock test in the real exam interface.'],
  ['Read the analysis', 'Score, rank, accuracy and time spent on each question.'],
  ['Revise the weak topics', 'Each weak topic links back to the page in the book.'],
];

const AUTHORS = [
  ['[NAME]', 'Founder and Physics author'],
  ['[NAME]', 'Chemistry author'],
  ['[NAME]', 'Biology author'],
];

export default function AboutPage() {
  return (
    <div className="pb-20 md:pb-0">
      <section className="container pb-12 pt-10 md:pt-16">
        <h1 className="max-w-[640px] font-display text-[36px] font-bold leading-[1.05] md:text-[52px]">
          We write the books, then we test what you learned from them.
        </h1>
        <p className="mt-5 max-w-[540px] text-[15px] leading-relaxed text-slate md:text-base">
          Pinene Academy is an educational publisher for Classes 9 to 12, JEE and NEET. Every book we publish has a matching set of
          online tests, so students can check their preparation chapter by chapter in the same format as the real exam.
        </p>
        <div className="mt-12 flex items-end justify-center gap-2 md:gap-5" aria-hidden>
          <BookCover book={{ id: 0, title: 'Biology', subject: 'Biology', classLevel: 'Class 11' }} tone="beige" label="" size="md" className="h-[120px] w-[90px] md:h-[172px] md:w-[129px]" />
          <BookCover book={{ id: 0, title: 'Mathematics', subject: 'Mathematics', classLevel: 'Class 11' }} tone="teal" label="" size="md" className="h-[144px] w-[108px] md:h-[204px] md:w-[153px]" />
          <BookCover book={{ id: 0, title: 'Physics', subject: 'Physics', classLevel: 'Class 11' }} tone="ink" label="" size="md" className="h-[168px] w-[126px] md:h-[240px] md:w-[180px]" />
          <BookCover book={{ id: 0, title: 'Chemistry', subject: 'Chemistry', classLevel: 'Class 11' }} tone="mustard" label="" size="md" className="max-sm:hidden h-[144px] w-[108px] md:h-[184px] md:w-[138px]" />
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="container grid gap-8 py-12 md:grid-cols-3">
          {AUDIENCES.map(([t, d]) => (
            <div key={t}>
              <h2 className="font-display text-lg font-semibold">{t}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container py-14 md:py-20">
        <h2 className="font-display text-[28px] font-bold md:text-[34px]">How a student uses Pinene</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 md:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="border-t-2 border-ink pt-4 max-sm:flex max-sm:gap-4 max-sm:border-t-0 max-sm:pt-0">
              <span className="font-display text-[34px] font-medium leading-none text-teal max-sm:text-2xl">{i + 1}</span>
              <div>
                <h3 className="mt-3 font-display text-[16px] font-semibold max-sm:mt-0">{t}</h3>
                <p className="mt-1 text-sm text-slate">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="container grid gap-8 pb-14 md:grid-cols-[1fr_2fr] md:pb-20">
        <div>
          <h2 className="font-display text-[28px] font-bold md:text-[30px]">The people behind the books</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate">
            Our authors are subject teachers and exam specialists. Add their photos, qualifications and years of teaching here.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {AUTHORS.map(([n, r], i) => (
            <div key={i} className="pa-card p-3">
              <div className="grid aspect-[4/3] place-items-center rounded-lg bg-[#E6EAE7] text-xs text-slate">Photo</div>
              <p className="mt-3 text-sm font-bold">{n}</p>
              <p className="text-[12px] text-slate">{r}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container pb-16 md:pb-24">
        <div className="flex flex-col gap-5 rounded-3xl bg-ink p-7 text-white md:flex-row md:items-center md:justify-between md:p-10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Schools and coaching centres</h2>
            <p className="mt-2 max-w-[460px] text-sm text-white/65">
              Bulk book orders and private test series for your students, with your own results dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/contact?topic=Bulk%20order" className="btn btn-mustard btn-lg">
              Talk to us
            </Link>
            <Link href="/books" className="btn btn-lg border border-white/25 text-white hover:bg-white/10">
              Browse books
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

import Link from 'next/link';
import { Check, MapPin, MessageCircle } from 'lucide-react';
import { SITE, whatsappLink } from '@/lib/pinene';
import { BookCover } from '@/components/pa/BookCover';
import { TeamSection, type TeamMember } from '@/components/pa/TeamSection';
import { serverGet } from '@/lib/serverApi';

export const metadata = {
  title: 'About us',
  description:
    'Pinene Academy writes books for Classes 9–12, JEE and NEET, runs NTA-style online mock tests, and now offers live classroom coaching in Bhubaneswar.',
};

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

const CLASSROOM = ['Classes taught from our own books', 'An online mock test after every chapter', 'Doubts solved in class, the same day'];

const centre = SITE.offices.find((o) => o.address.includes('Odisha')) ?? SITE.offices[SITE.offices.length - 1];

export default async function AboutPage() {
  const team = await serverGet<TeamMember[]>('/team');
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

      <section aria-labelledby="classroom-title" className="container pb-14 md:pb-20">
        <div className="grid items-center gap-8 rounded-3xl bg-teal-soft p-7 md:p-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-teal">
              <span className="h-2 w-2 rounded-full bg-mustard" aria-hidden />
              New in Odisha
            </span>
            <h2 id="classroom-title" className="mt-4 font-display text-[30px] font-bold leading-tight md:text-[40px]">
              Live classroom coaching is here
            </h2>
            <p className="mt-3 max-w-[520px] text-[15px] leading-relaxed text-slate md:text-base">
              Learn in class from our own books, then practise with our online mock tests. Books, classes and tests from one team.
            </p>
            <ul className="mt-6 grid gap-2.5">
              {CLASSROOM.map((t) => (
                <li key={t} className="flex items-center gap-3 text-[15px] font-medium text-ink">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal text-white">
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/contact?topic=Live%20classroom%20coaching" className="btn btn-teal btn-lg">
                Ask about batches
              </Link>
              <a
                href={whatsappLink('Hi Pinene Academy, I want to know about live classroom coaching batches.')}
                target="_blank"
                rel="noreferrer"
                className="btn btn-lg border border-ink/15 bg-white text-ink hover:border-ink/30"
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp us
              </a>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-7 text-center shadow-sm">
            <p className="font-display text-[64px] font-bold leading-none text-teal md:text-[80px]">3-in-1</p>
            <p className="mx-auto mt-3 max-w-[250px] font-display text-[18px] font-semibold leading-snug text-ink">
              Books, live classes and online tests from one team
            </p>
            <p className="mx-auto mt-2 max-w-[250px] text-[13px] leading-snug text-slate">One of the first in Odisha to offer all three.</p>
            <p className="mt-5 flex items-center justify-center gap-1.5 border-t border-line pt-4 text-[13px] text-slate">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {centre.address.split(',').slice(-3).join(',').trim()}
            </p>
          </div>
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

      <TeamSection initial={team} />

      <section className="container pb-16 pt-14 md:pb-24 md:pt-20">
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

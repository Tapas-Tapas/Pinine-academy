import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, BarChart3, BookOpen, Check, GraduationCap, Lightbulb, MapPin, MessageCircle, MonitorCheck, Presentation, RefreshCw } from 'lucide-react';
import { SITE, whatsappLink } from '@/lib/pinene';
import { LogoMark } from '@/components/pa/Logo';
import { H5_WRAP, Swoosh } from '@/components/pa/h5';
import { cn } from '@/lib/utils';
import { TeamSection, type TeamMember } from '@/components/pa/TeamSection';
import { serverGet } from '@/lib/serverApi';

export const metadata = {
  title: 'About us',
  description:
    'Pinene Academy writes books for Classes 9–12, JEE and NEET, runs NTA-style online mock tests, and now offers live classroom coaching in Bhubaneswar.',
};

const APPROACH = [
  { icon: Lightbulb, t: 'Concept-based learning', d: 'Building strong fundamentals through systematic and complete teaching.' },
  { icon: GraduationCap, t: 'Expert academic guidance', d: 'Structured learning and focused preparation for school and competitive exams.' },
  { icon: BookOpen, t: 'Quality study materials', d: 'Carefully designed, syllabus-based books and practice resources.' },
  { icon: MonitorCheck, t: 'Smart test preparation', d: 'Chapter-wise online tests and NTA-pattern computer-based mock tests.' },
  { icon: BarChart3, t: 'Performance analysis', d: 'Instant results and topic-wise feedback to find strengths and weak areas.' },
  { icon: RefreshCw, t: 'Continuous improvement', d: 'Regular practice, self-assessment and step-by-step learning.' },
];

const CLASSROOM = ['Classes taught from our own books', 'An online mock test after every chapter', 'Doubts solved in class, the same day'];

const centre = SITE.offices.find((o) => o.address.includes('Odisha')) ?? SITE.offices[SITE.offices.length - 1];

const H2 = 'font-head font-bold leading-[1.15] tracking-[-0.01em] [font-stretch:90%]';

export default async function AboutPage() {
  const team = await serverGet<TeamMember[]>('/team');
  return (
    <div className="bg-[#FCFCFF] pb-20 font-tight text-h5-text md:pb-0">
      {/* Title band with the students photo */}
      <section
        className="relative overflow-hidden border-b-[3px] border-h5-yellow"
        style={{ background: 'linear-gradient(100deg,#EAF5FF 0,#CBE6FF 40%,#8CC6FB 100%)' }}
      >
        <div className={cn(H5_WRAP, 'flex flex-col items-stretch gap-4 pt-[26px] md:flex-row md:items-center md:justify-between md:gap-7 md:pt-14 xl:pt-[62px]')}>
          <div className="max-w-[640px] md:pb-10">
            <h1 className={cn(H2, 'text-[36px] leading-[1.08] md:text-[50px]')}>
              About <span className="text-h5-navy">PINENE ACADEMY</span>
            </h1>
            <p className={cn(H2, 'mt-2.5 text-[23px] text-h5-green [font-stretch:88%] md:text-[29px]')}>
              Building knowledge. Nurturing talent. Creating achievers.
            </p>
            <Swoosh className="mt-1" />
            <p className="mt-4 text-[17px] font-medium leading-[1.55] md:text-[18px]">
              <strong>PINENE ACADEMY</strong> is committed to giving students quality education, strong concepts and the right guidance to
              do well in competitive exams. We publish books and run online mock tests for Classes 9–12, Foundation, IIT-JEE and NEET, and
              now teach in live classrooms in Odisha.
            </p>
          </div>
          <Image
            src="/home/students.webp"
            alt="Two smiling students in Pinene Academy T-shirts holding books"
            width={1280}
            height={1030}
            priority
            sizes="(min-width: 1280px) 500px, (min-width: 768px) 350px, 300px"
            className="h-auto w-[300px] self-center md:w-[350px] md:self-end xl:w-[500px]"
          />
        </div>
      </section>

      {/* What we believe */}
      <section className={cn(H5_WRAP, 'grid gap-5 py-10 md:py-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-end lg:gap-[72px] xl:py-16')}>
        <p className={cn(H2, 'text-[26px] leading-[1.25] md:text-[32px]')}>
          We believe success begins with a clear understanding of concepts, steady practice and the right place to learn.
        </p>
        <p className="text-[17px] font-medium leading-relaxed text-[#28356B] md:text-[18px]">
          We teach by making hard topics simple, building problem-solving skills, and helping students learn with confidence. Every book
          we publish has a matching set of online tests, so students can check each chapter in the real exam format.
        </p>
      </section>

      {/* Our approach, six points around the logo on wide screens */}
      <section className="overflow-hidden bg-[#0A1652] py-10 text-white md:py-14">
        <div className={H5_WRAP}>
          <h2 className={cn(H2, 'text-center text-[28px] text-[#FFD21A] md:text-[34px]')}>Our approach to excellence</h2>
          <div className="mt-7 grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:mt-9 xl:grid-cols-[minmax(0,1fr)_300px_minmax(0,1fr)] xl:grid-rows-3 xl:gap-y-8">
            {APPROACH.map((a, i) => (
              <div
                key={a.t}
                className={cn(
                  'flex items-start gap-4 xl:items-center',
                  i < 3 ? 'xl:col-start-1 xl:flex-row-reverse xl:text-right' : 'xl:col-start-3',
                  ['xl:row-start-1', 'xl:row-start-2', 'xl:row-start-3'][i % 3]
                )}
              >
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-h5-yellow text-h5-text">
                  <a.icon className="h-[30px] w-[30px]" strokeWidth={1.9} aria-hidden />
                </span>
                <span>
                  <h3 className={cn(H2, 'text-[21px] text-white')}>{a.t}</h3>
                  <p className="mt-1 text-[16px] text-white/80">{a.d}</p>
                </span>
              </div>
            ))}
            <div className="hidden place-items-center xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:grid" aria-hidden>
              <span className="grid h-[260px] w-[260px] place-items-center rounded-full border-[5px] border-[#5C74D6] bg-white/5">
                <span className="grid h-[180px] w-[180px] place-items-center rounded-full bg-white p-6">
                  <LogoMark className="h-full w-full" />
                </span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Vision and mission */}
      <section className="grid md:grid-cols-2">
        <div className="bg-[#E9EFFD] px-4 py-10 md:px-[26px] md:py-14 xl:pl-[max(34px,calc((100vw-1440px)/2+34px))] xl:pr-12">
          <h2 className={cn(H2, 'text-[28px] md:text-[34px]')}>Our vision</h2>
          <Swoosh className="mt-1" width={120} />
          <p className="mt-3 max-w-[560px] text-[17px] font-medium leading-relaxed md:text-[18px]">
            To become a trusted centre of academic excellence that inspires young minds, builds scientific thinking and prepares students
            for their study and career goals.
          </p>
        </div>
        <div className="bg-[#DFF5E3] px-4 py-10 md:px-[26px] md:py-14 xl:pl-12 xl:pr-[max(34px,calc((100vw-1440px)/2+34px))]">
          <h2 className={cn(H2, 'text-[28px] md:text-[34px]')}>Our mission</h2>
          <Swoosh className="mt-1" width={120} />
          <p className="mt-3 max-w-[560px] text-[17px] font-medium leading-relaxed md:text-[18px]">
            To make quality education easy to reach, engaging and result-focused, through good teaching, our own books, regular tests and
            personal guidance.
          </p>
        </div>
      </section>

      {/* Live classroom coaching in Odisha */}
      <section aria-labelledby="classroom-title" className="bg-[#DFF5E3]/60 py-10 md:py-14">
        <div className={cn(H5_WRAP, 'grid items-center gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12')}>
          <div>
            <span className="inline-block rounded bg-h5-green px-3.5 py-1.5 text-[16px] font-bold text-white md:text-[17px]">New in Odisha</span>
            <h2 id="classroom-title" className={cn(H2, 'mt-4 text-[30px] md:text-[40px]')}>
              Live classroom coaching is here
            </h2>
            <p className="mt-3 max-w-[620px] text-[17px] font-medium leading-relaxed md:text-[19px]">
              Learn in class from our own books, then practise with our online mock tests. Books, classes and tests from one team.
            </p>
            <ul className="mt-6 grid gap-2.5">
              {CLASSROOM.map((t) => (
                <li key={t} className="flex items-center gap-3 text-[17px] font-medium">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-h5-green text-white">
                    <Check className="h-3.5 w-3.5" strokeWidth={3.2} aria-hidden />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/contact?topic=Live%20classroom%20coaching" className="h5-btn h5-btn-green">
                Ask about batches
              </Link>
              <a
                href={whatsappLink('Hi Pinene Academy, I want to know about live classroom coaching batches.')}
                target="_blank"
                rel="noreferrer"
                className="h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] shadow-none"
              >
                <MessageCircle className="h-5 w-5" aria-hidden /> WhatsApp us
              </a>
            </div>
          </div>

          <div className="rounded-[14px] bg-white px-6 pb-7 pt-8 text-center shadow-[0_8px_20px_-14px_rgba(11,27,90,.6)] md:px-[30px] md:pt-[34px]">
            <div className="flex justify-center gap-2" aria-hidden>
              {[BookOpen, Presentation, MonitorCheck].map((I, i) => (
                <span key={i} className="grid h-12 w-12 place-items-center rounded-xl bg-[#E9EFFD] text-h5-blue">
                  <I className="h-6 w-6" strokeWidth={1.9} />
                </span>
              ))}
            </div>
            <p className={cn(H2, 'mt-3.5 text-[64px] leading-none text-h5-green [font-stretch:88%] md:text-[76px]')}>3-in-1</p>
            <h3 className={cn(H2, 'mx-auto mt-3 max-w-[300px] text-[20px]')}>Books, live classes and online tests from one team</h3>
            <p className="mx-auto mt-2 max-w-[320px] text-[17px] font-semibold md:text-[18px]">
              One of <span className="font-['Comic_Sans_MS','Comic_Sans',var(--font-kalam),cursive] font-bold">Odisha&apos;s best institutions</span>, offering all
              three programs <span className="font-['Comic_Sans_MS','Comic_Sans',var(--font-kalam),cursive] font-bold">under one roof</span>.
            </p>
            <p className="mt-[18px] flex items-center justify-center gap-2 border-t-[1.5px] border-[#C9D3EE] pt-4 font-medium">
              <MapPin className="h-[18px] w-[18px] shrink-0 text-h5-blue" aria-hidden />
              {centre.address.split(',').slice(-3).join(',').trim()}
            </p>
          </div>
        </div>
      </section>

      <TeamSection initial={team} />

      {/* Closing line and the schools banner */}
      <section className={cn(H5_WRAP, 'grid items-center gap-6 pb-10 pt-12 md:pb-14 md:pt-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16')}>
        <h2 className={cn(H2, 'text-[30px] md:text-[38px]')}>
          Build strong concepts. <span className="text-h5-green">Master every test.</span> Achieve your dream!
        </h2>
        <div>
          <p className="text-[17px] font-medium leading-relaxed md:text-[18px]">
            At PINENE ACADEMY,{' '}
            <strong>every concept builds confidence, every practice makes you stronger, and every win brings students closer to their dreams.</strong>
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/books" className="h5-btn">
              Browse books
            </Link>
            <Link href="/examinations" className="h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] shadow-none">
              See mock tests
            </Link>
          </div>
        </div>
      </section>
      <div className={cn(H5_WRAP, 'pb-14 md:pb-20')}>
        <section className="h5-card h5-navy flex flex-wrap items-center justify-between gap-5 md:p-[30px]">
          <div>
            <h2 className={cn(H2, 'text-[26px] text-[#FFD21A] md:text-[30px]')}>Schools and coaching centres</h2>
            <p className="mt-1.5 text-[17px] text-white/85">Bulk book orders and private test series for your students.</p>
          </div>
          <Link href="/contact?topic=Bulk%20order" className="h5-btn h5-btn-yellow">
            Talk to us <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden />
          </Link>
        </section>
      </div>
    </div>
  );
}

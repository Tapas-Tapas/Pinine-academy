'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Bell, CalendarPlus, CircleCheck } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { STUDENT_CLASSES, useAuth } from '@/lib/AuthContext';
import { MyRegistration, errorMessage, useMyRegistrations } from '@/lib/data';
import { ApiExam, Exam, examMeta, fmtDuration, fmtTime, fromApiExam } from '@/lib/pinene';
import { H5_WRAP, PageBand } from '@/components/pa/h5';
import { displayName } from '@/components/pa/SiteHeader';
import { Spinner } from '@/components/pa/Section';

const LBL = 'flex min-w-0 flex-col gap-1.5 text-[15.5px] font-semibold';
const OUTLINE = 'h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] !shadow-none';
const longDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** A calendar file for the test window, so the student can add it to their phone's calendar. */
function calendarFile(exam: Exam) {
  const t = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const text = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pinene Academy//Tests//EN',
    'BEGIN:VEVENT',
    `UID:exam-${exam.id}@pineneacademy`,
    `DTSTAMP:${t(new Date().toISOString())}`,
    `DTSTART:${t(exam.start_datetime)}`,
    `DTEND:${t(exam.end_datetime)}`,
    `SUMMARY:${exam.title.replace(/[,;\n]/g, ' ')}`,
    `URL:${window.location.origin}/examinations/${exam.id}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  a.download = 'pinene-test.ics';
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function RegisterForTestPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const regs = useMyRegistrations(isAuthenticated);
  const [raw, setRaw] = useState<ApiExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ name: '', phone: '', klass: '12', medium: 'English', agree: true });
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<MyRegistration | null>(null);

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) router.replace(`/sign-in?next=${encodeURIComponent(`/examinations/${id}/register`)}`);
  }, [isLoadingAuth, isAuthenticated, id, router]);

  useEffect(() => {
    apiClient
      .get<ApiExam>(`/exams/${id}`)
      .then((r) => setRaw(r.data))
      .catch(() => setRaw(null))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (user) setF((x) => ({ ...x, name: displayName(user) || '', phone: user.whatsapp || '', klass: user.student_class || '12', medium: user.medium || 'English' }));
  }, [user]);

  const existing = regs.items.find((r) => r.exam_id === Number(id));
  const shown = ticket || existing || null;

  if (loading || isLoadingAuth || !isAuthenticated)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  if (!raw)
    return (
      <div className={`${H5_WRAP} py-20 text-center font-tight`}>
        <h1 className="font-head text-[29px] font-bold">This test isn&apos;t available</h1>
        <Link href="/examinations" className="h5-btn h5-btn-green mt-5">
          See all tests
        </Link>
      </div>
    );

  const exam = fromApiExam(raw);
  const m = examMeta(exam);
  const start = new Date(exam.start_datetime);
  const end = new Date(exam.end_datetime);
  const open = exam.current_status === 'UPCOMING';
  const marks = raw.default_marks ? ` (+${raw.default_marks}${raw.default_negative ? `, −${raw.default_negative}` : ''})` : '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return toast.error('Enter the name to print on your result.');
    if (!f.agree) return toast.error('Confirm that you will write the test in one sitting.');
    setBusy(true);
    try {
      const r = await apiClient.post(`/exams/${exam.id}/register`, { name_on_result: f.name.trim(), whatsapp: f.phone.trim(), student_class: f.klass, medium: f.medium });
      setTicket(r.data);
      regs.reload();
      toast.success('You are registered');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not register. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const facts: [string, string][] = [
    ['Date', longDate(start)],
    ['Window', `${fmtTime(start)}–${fmtTime(end)}`],
    ['Questions', String(m.questions)],
    ['Marks', `${m.marks}${marks}`],
    ['Time', fmtDuration(exam.duration_minutes)],
    ['Attempts', exam.max_attempts && exam.max_attempts > 1 ? String(exam.max_attempts) : 'One'],
  ];

  return (
    <div className="font-tight text-h5-text">
      <PageBand title={shown ? 'You are registered' : 'Register for the test'} intro="It takes a minute. You can write a live test once, inside its window." />
      <div className={`${H5_WRAP} pt-5 md:pt-[30px]`}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="h5-card flex flex-col gap-[18px]">
            {shown ? (
              <>
                <p role="status" className="flex items-center gap-3 rounded-[14px] border border-[#8ED7A5] bg-[#DDF6E0] px-4 py-3.5 text-[18px] font-semibold text-[#07491A]">
                  <CircleCheck className="h-6 w-6 shrink-0" aria-hidden /> You are registered
                </p>
                <div className="rounded-2xl border-2 border-dashed border-[#7F97D8] bg-[#E9EFFD] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3.5">
                    <span>
                      <span className="text-[15px] text-[#3B4675]">Registration ID</span>
                      <strong className="num block font-head text-[25px] font-bold leading-none">{shown.reg_code}</strong>
                    </span>
                    <span className="h5-k" data-k="g">
                      {m.type}
                    </span>
                  </div>
                  <dl className="mt-[18px] grid grid-cols-2 gap-3.5">
                    {[
                      ['Candidate', shown.name_on_result],
                      ['Opens', `${shortDate(start)}, ${fmtTime(start)}`],
                      ['Medium', shown.medium],
                      ['Closes', fmtTime(end)],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-[15px] text-[#3B4675]">{k}</dt>
                        <dd className="font-bold">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="flex flex-wrap gap-3.5 max-md:flex-col">
                  <Link href="/dashboard" className="h5-btn h5-btn-green">
                    Go to my dashboard
                  </Link>
                  <button type="button" onClick={() => calendarFile(exam)} className={OUTLINE}>
                    <CalendarPlus className="h-5 w-5" aria-hidden /> Add to calendar
                  </button>
                </div>
              </>
            ) : open && !user?.email_verified ? (
              <>
                <h2 className="font-head text-[23px] font-bold md:text-[25px]">Verify your email first</h2>
                <p className="text-[#3B4675]">We sent a 6-digit code when you signed up. Verify your email, then come back to register.</p>
                <Link href={`/sign-up?step=verify&next=${encodeURIComponent(`/examinations/${exam.id}/register`)}`} className="h5-btn h5-btn-green self-start">
                  Verify my email
                </Link>
              </>
            ) : !open ? (
              <>
                <h2 className="font-head text-[23px] font-bold md:text-[25px]">Registration is closed</h2>
                <p className="text-[#3B4675]">Registration closes when a live test opens. See the other tests coming up.</p>
                <Link href="/examinations" className="h5-btn h5-btn-green self-start">
                  Back to tests
                </Link>
              </>
            ) : (
              <form onSubmit={submit} className="flex flex-col gap-[18px]">
                <h2 className="font-head text-[23px] font-bold md:text-[25px]">Your details</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className={LBL}>
                    Name on result
                    <input className="h5-input" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                  </label>
                  <label className={LBL}>
                    WhatsApp number
                    <input className="h5-input" inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                    <small className="text-[14px] font-medium text-[#3B4675]">Only used to contact you about this test.</small>
                  </label>
                  <label className={LBL}>
                    Class
                    <select className="h5-input" value={f.klass} onChange={(e) => setF({ ...f, klass: e.target.value })}>
                      {STUDENT_CLASSES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={LBL}>
                    Medium
                    <select className="h5-input" value={f.medium} onChange={(e) => setF({ ...f, medium: e.target.value })}>
                      {['English', 'Hindi', 'Odia'].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="flex min-h-11 items-center gap-3 font-medium">
                  <input type="checkbox" className="h-[22px] w-[22px] shrink-0 accent-h5-navy" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />
                  I will write the test in one sitting and submit before the window closes.
                </label>
                <div className="flex flex-wrap gap-3.5 max-md:flex-col">
                  <button type="submit" disabled={busy} className="h5-btn h5-btn-green">
                    {busy ? 'Registering…' : 'Confirm registration'}
                  </button>
                  <Link href="/examinations" className={OUTLINE}>
                    Back to tests
                  </Link>
                </div>
              </form>
            )}
          </section>

          <aside className="h5-card h5-navy flex flex-col gap-4">
            <span className="h5-k self-start" data-k="g">
              {m.type}
            </span>
            <h2 className="font-head text-[26px] font-bold leading-[1.2] text-white md:text-[29px]">{exam.title}</h2>
            <dl className="flex flex-col gap-3">
              {facts.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3.5 border-t border-white/25 pt-[11px]">
                  <dt>{k}</dt>
                  <dd className="text-right font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="flex items-start gap-3.5">
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-[#FFD21A]" aria-hidden />
              We remind you in the app and by email before it opens.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

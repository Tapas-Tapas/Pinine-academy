'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Check, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { STUDENT_CLASSES, TARGET_EXAMS, useAuth } from '@/lib/AuthContext';
import { Swoosh } from './h5';
import { GOOGLE_CLIENT_ID, GoogleButton, SHOW_GOOGLE } from './GoogleButton';
import { Logo } from './Logo';
import { isAdminUser } from './SiteHeader';
import { safeNext } from '@/lib/safeNext';
import { SIGNED_OUT_REASON } from '@/lib/apiClient';

const LBL = 'flex flex-col gap-1.5 text-[15.5px] font-semibold';
const CTA = 'h5-btn h5-btn-green min-h-14 w-full text-[18px]';

type Step = 'form' | 'otp-login' | 'otp-login-code' | 'reset' | 'reset-code' | 'verify' | 'google-details';

export function AuthScreen({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next')); // only a path on this site (see lib/safeNext.ts)
  const { user, login, register, googleSignIn, requestOtp, verifyOtp, resetPassword } = useAuth();
  const [step, setStep] = useState<Step>(params.get('step') === 'verify' ? 'verify' : 'form');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({
    email: '', password: '', name: '', whatsapp: '', student_class: '12', target_exam: 'jee', consent: false, code: '', newPassword: '',
  });
  // A new Google user: the ID token is kept for one more try once they've added their class and exam.
  const [google, setGoogle] = useState<{ credential: string; email: string; name: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  // Signed out because the account signed in on another device: say so here.
  useEffect(() => {
    try {
      const why = sessionStorage.getItem(SIGNED_OUT_REASON);
      if (why) {
        sessionStorage.removeItem(SIGNED_OUT_REASON);
        setError(why);
      }
    } catch {}
  }, []);

  // Opening /sign-up?step=verify while signed in: verify that account's email.
  useEffect(() => {
    if (step === 'verify' && user && !f.email) setF((s) => ({ ...s, email: user.email }));
  }, [step, user, f.email]);

  const goAfter = (u: any) => router.push(next || (isAdminUser(u) ? '/admin' : '/dashboard'));
  const go = (s: Step) => {
    setError('');
    setF((x) => ({ ...x, code: '' }));
    setStep(s);
  };
  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const onSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.email.trim() || !f.password) return setError('Enter your email and your password.');
    run(async () => {
      const r = await login(f.email, f.password);
      if (r.code === 'email_not_verified') {
        toast.message('Verify your email to sign in', { description: `We sent a 6-digit code to ${f.email.trim()}.` });
        return go('verify');
      }
      if (!r.success) return setError(r.message);
      toast.success('Signed in');
      goAfter(r.user);
    });
  };

  const onSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setError('Enter your full name.');
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError('Enter a valid email. We send your sign-in codes there.');
    if (f.password.length < 8) return setError('Use at least 8 characters for your password.');
    if (!f.consent) return setError('Tick the box to accept the privacy policy.');
    run(async () => {
      const r = await register({
        email: f.email, password: f.password, full_name: f.name.trim(), student_class: f.student_class,
        target_exam: f.target_exam, whatsapp: f.whatsapp.trim(), consent: f.consent,
      });
      if (!r.success) return setError(r.message);
      toast.success('Account created', {
        description:
          r.next === 'resend_code'
            ? 'Tap "Send a new code" to get your 6-digit code.'
            : `We sent a 6-digit code to ${f.email.trim()}.`,
      });
      go('verify');
    });
  };

  const onGoogle = (credential: string) =>
    run(async () => {
      const r = await googleSignIn(credential);
      if (r.success) {
        toast.success('Signed in');
        return goAfter(r.user);
      }
      if (r.code === 'google_details_needed') {
        setGoogle({ credential, email: r.email || '', name: r.name || '' });
        setF((x) => ({ ...x, consent: false }));
        return go('google-details');
      }
      setError(r.message);
    });

  const onGoogleDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!google) return go('form');
    if (!f.consent) return setError('Tick the box to accept the privacy policy.');
    run(async () => {
      const r = await googleSignIn(google.credential, { student_class: f.student_class, target_exam: f.target_exam, consent: true });
      if (r.success) {
        toast.success('Account created');
        return goAfter(r.user);
      }
      if (r.code === 'google_invalid') {
        // Google's sign-in token lasts about an hour.
        setGoogle(null);
        go('form');
        return setError('Your Google sign-in expired. Press "Continue with Google" again.');
      }
      setError(r.message);
    });
  };

  const sendCode = (purpose: 'login' | 'reset' | 'verify', then?: Step) =>
    run(async () => {
      if (!f.email.trim()) return setError('Enter your email.');
      const r = await requestOtp(f.email, purpose);
      if (!r.success) return setError(r.message);
      toast.success('Code sent', { description: `If ${f.email.trim()} has an account, a 6-digit code is on its way.` });
      if (then) go(then);
    });

  const onCode = (purpose: 'login' | 'verify') => (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(f.code.trim())) return setError('Enter the 6-digit code from the email.');
    run(async () => {
      const r = await verifyOtp(f.email, purpose, f.code);
      if (!r.success) return setError(r.message);
      toast.success(purpose === 'verify' ? 'Email verified' : 'Signed in');
      goAfter(r.user);
    });
  };

  const onReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(f.code.trim())) return setError('Enter the 6-digit code from the email.');
    if (f.newPassword.length < 8) return setError('Use at least 8 characters for the new password.');
    run(async () => {
      const r = await resetPassword(f.email, f.code, f.newPassword);
      if (!r.success) return setError(r.message);
      toast.success('Password changed', { description: 'Sign in with your new password.' });
      setF((x) => ({ ...x, password: '', newPassword: '', code: '' }));
      go('form');
    });
  };

  const qs = next ? `?next=${encodeURIComponent(next)}` : '';
  const heading: Record<Step, string> = {
    form: mode === 'sign-in' ? 'Welcome back' : 'Create your account',
    'otp-login': 'Sign in with a code',
    'otp-login-code': 'Enter your code',
    reset: 'Reset your password',
    'reset-code': 'Choose a new password',
    verify: 'Verify your email',
    'google-details': 'Finish creating your account',
  };

  const emailField = (
    <label className={LBL}>
      Email
      <input className="h5-input" type="email" autoComplete="email" placeholder="you@example.com" value={f.email} onChange={set('email')} />
    </label>
  );
  const codeField = (
    <label className={LBL}>
      6-digit code
      <input
        className="h5-input num text-center font-head !text-[26px] font-bold tracking-[0.4em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={f.code}
        onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
        autoFocus
      />
      <span className="text-[14px] font-medium text-[#3B4675]">Sent to {f.email.trim() || 'your email'}. It expires in 10 minutes.</span>
    </label>
  );
  const classFields = (
    <div className="grid grid-cols-2 gap-3.5">
      <label className={LBL}>
        Class
        <select className="h5-input" value={f.student_class} onChange={set('student_class')}>
          {STUDENT_CLASSES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className={LBL}>
        Preparing for
        <select className="h5-input" value={f.target_exam} onChange={set('target_exam')}>
          {TARGET_EXAMS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.short}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
  const consentField = (
    <label className="flex min-h-11 items-start gap-3 text-[15px] font-medium">
      <input type="checkbox" className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-h5-navy" checked={f.consent} onChange={set('consent')} />
      <span>
        I accept the <Link href="/privacy" className="font-bold text-[#0A3FB0] underline">privacy policy</Link> and <Link href="/terms" className="font-bold text-[#0A3FB0] underline">terms</Link>. If I am under 18, a parent or guardian agrees too.
      </span>
    </label>
  );
  const googleBlock = SHOW_GOOGLE ? (
    <div className="mb-4 space-y-4">
      <div>
        <GoogleButton text={mode === 'sign-up' ? 'signup_with' : 'continue_with'} onCredential={onGoogle} onError={setError} />
        {mode === 'sign-up' && GOOGLE_CLIENT_ID && (
          <p className="mt-2 text-center text-[14px] text-[#3B4675]">Quickest way in: no password to remember and no email code.</p>
        )}
      </div>
      <div className="flex items-center gap-3 text-[15px] font-semibold text-[#3B4675]">
        <span className="h-px flex-1 bg-[#DDE5F8]" />
        or use your email
        <span className="h-px flex-1 bg-[#DDE5F8]" />
      </div>
    </div>
  ) : null;
  const back = (to: Step, label = 'Back') => (
    <button type="button" onClick={() => go(to)} className="h5-link">
      {label}
    </button>
  );

  return (
    <div className="grid min-h-screen bg-white font-tight text-h5-text xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Picture side: a row above the form on tablets, hidden on phones */}
      <aside
        className="relative hidden overflow-hidden border-b-4 border-h5-yellow px-[26px] pt-[26px] md:flex md:flex-row md:items-end xl:flex-col xl:justify-between xl:border-b-0 xl:border-r-4 xl:px-14 xl:pt-9"
        style={{ background: 'linear-gradient(150deg,#EAF5FF,#CBE6FF 45%,#7DBEFA)' }}
      >
        <div className="relative z-[2] w-[430px] shrink-0 pb-[30px] xl:w-auto">
          <Logo size="lg" />
          <h1 className="mt-[26px] font-head text-[36px] font-bold leading-[1.12] [font-stretch:90%] xl:mt-[34px] xl:text-[46px]">
            Books, tests and results.
            <br />
            <span className="text-h5-green">One account.</span>
          </h1>
          <Swoosh className="mt-1" />
          <ul className="mt-5 flex flex-col gap-3 text-[18px]">
            {['Write live mock tests and PYQ papers', 'See your rank and the topics to revise', 'Track your book orders'].map((t) => (
              <li key={t} className="flex items-center gap-3.5">
                <Check className="h-6 w-6 shrink-0 text-h5-green" strokeWidth={3} aria-hidden />
                <strong>{t}</strong>
              </li>
            ))}
          </ul>
        </div>
        <Image
          src="/home/students.webp"
          alt="Two smiling students in Pinene Academy T-shirts holding books"
          width={2570}
          height={2058}
          priority
          sizes="(min-width: 1280px) 520px, 340px"
          className="relative z-[2] -ml-5 block h-auto w-[340px] self-end xl:ml-0 xl:w-[520px] xl:self-center"
        />
      </aside>

      {/* Form side */}
      <main className="flex justify-center border-t-4 border-h5-yellow px-4 pb-9 pt-[18px] md:border-t-0 md:px-[26px] md:pb-14 md:pt-9 xl:items-center xl:px-20 xl:py-11">
        <div className="w-full max-w-[540px]">
          <div className="pb-5 md:hidden">
            <Logo size="lg" />
          </div>
          {step === 'form' && (
            <nav aria-label="Account" className="flex gap-2.5">
              <Link href={`/sign-in${qs}`} aria-current={mode === 'sign-in' ? 'page' : undefined} data-on={mode === 'sign-in' ? 'true' : undefined} className="h5-tab h5-tab-lg flex-1 justify-center px-2">
                Sign in
              </Link>
              <Link href={`/sign-up${qs}`} aria-current={mode === 'sign-up' ? 'page' : undefined} data-on={mode === 'sign-up' ? 'true' : undefined} className="h5-tab h5-tab-lg flex-1 justify-center px-2">
                Create account
              </Link>
            </nav>
          )}

          <h2 className="mt-5 font-head text-[29px] font-bold leading-[1.15] md:text-[31px]">{heading[step]}</h2>
          {step === 'verify' && (
            <p className="mt-1.5 text-[17px]">
              Enter the code we emailed you. You can sign in once your email is verified.
            </p>
          )}

          {error && (
            <p role="alert" className="mb-1 mt-4 rounded-xl bg-[#FFDADA] px-3.5 py-3 text-[16px] font-medium text-[#9E0808]">
              {error}
            </p>
          )}

          <div className="mt-5">
            {step === 'form' && googleBlock}

            {step === 'form' && mode === 'sign-in' && (
              <form onSubmit={onSignIn} className="flex flex-col gap-4" noValidate>
                {emailField}
                <PasswordField value={f.password} onChange={set('password')} show={show} setShow={setShow} autoComplete="current-password" />
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <button type="button" className="h5-link" onClick={() => go('otp-login')}>
                    Email me a code instead
                  </button>
                  <button type="button" className="h5-link" onClick={() => go('reset')}>
                    Forgot password?
                  </button>
                </div>
                <button disabled={busy} className={CTA}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}

            {step === 'form' && mode === 'sign-up' && (
              <form onSubmit={onSignUp} className="flex flex-col gap-4" noValidate>
                <label className={LBL}>
                  Full name
                  <input className="h5-input" placeholder="Your name" autoComplete="name" value={f.name} onChange={set('name')} />
                </label>
                {emailField}
                <label className={LBL}>
                  WhatsApp number (optional)
                  <input className="h5-input" inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" value={f.whatsapp} onChange={set('whatsapp')} />
                  <span className="text-[14px] font-medium text-[#3B4675]">For order updates and exam reminders.</span>
                </label>
                {classFields}
                <PasswordField value={f.password} onChange={set('password')} show={show} setShow={setShow} autoComplete="new-password" />
                {consentField}
                <button disabled={busy} className={CTA}>
                  {busy ? 'Creating account…' : 'Create account'}
                </button>
              </form>
            )}

            {step === 'otp-login' && (
              <form onSubmit={(e) => (e.preventDefault(), sendCode('login', 'otp-login-code'))} className="flex flex-col gap-4" noValidate>
                {emailField}
                <button disabled={busy} className={CTA}>
                  {busy ? 'Sending…' : 'Email me a code'}
                </button>
                {back('form', 'Use my password instead')}
              </form>
            )}

            {step === 'otp-login-code' && (
              <form onSubmit={onCode('login')} className="flex flex-col gap-4" noValidate>
                {codeField}
                <button disabled={busy} className={CTA}>
                  {busy ? 'Checking…' : 'Sign in'}
                </button>
                <div className="flex flex-wrap justify-between gap-x-4">
                  {back('otp-login', 'Change email')}
                  <button type="button" disabled={busy} onClick={() => sendCode('login')} className="h5-link">
                    Send a new code
                  </button>
                </div>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={(e) => (e.preventDefault(), sendCode('reset', 'reset-code'))} className="flex flex-col gap-4" noValidate>
                {emailField}
                <button disabled={busy} className={CTA}>
                  {busy ? 'Sending…' : 'Email me a code'}
                </button>
                {back('form', 'Back to sign in')}
              </form>
            )}

            {step === 'reset-code' && (
              <form onSubmit={onReset} className="flex flex-col gap-4" noValidate>
                {codeField}
                <label className={LBL}>
                  New password
                  <input className="h5-input" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={f.newPassword} onChange={set('newPassword')} />
                </label>
                <button disabled={busy} className={CTA}>
                  {busy ? 'Saving…' : 'Change password'}
                </button>
                <div className="flex flex-wrap justify-between gap-x-4">
                  {back('reset', 'Change email')}
                  <button type="button" disabled={busy} onClick={() => sendCode('reset')} className="h5-link">
                    Send a new code
                  </button>
                </div>
              </form>
            )}

            {step === 'google-details' && google && (
              <form onSubmit={onGoogleDetails} className="flex flex-col gap-4" noValidate>
                <p className="text-[16px]">
                  Signing up with Google as <b>{google.email}</b>. Two more things and you&apos;re in.
                </p>
                {classFields}
                {consentField}
                <button disabled={busy} className={CTA}>
                  {busy ? 'Creating account…' : 'Create account'}
                </button>
                {back('form', 'Use a different account')}
              </form>
            )}

            {step === 'verify' && (
              <form onSubmit={onCode('verify')} className="flex flex-col gap-4" noValidate>
                {codeField}
                <button disabled={busy} className={CTA}>
                  {busy ? 'Checking…' : 'Verify email'}
                </button>
                <div className="flex flex-wrap justify-between gap-x-4">
                  {user ? (
                    <button type="button" onClick={() => goAfter(user)} className="h5-link !text-[#3B4675]">
                      Do this later
                    </button>
                  ) : (
                    back('form', mode === 'sign-up' ? 'Back' : 'Back to sign in')
                  )}
                  <button type="button" disabled={busy} onClick={() => sendCode('verify')} className="h5-link">
                    Send a new code
                  </button>
                </div>
              </form>
            )}
          </div>
          <p className="mt-8 text-center">
            <Link href="/" className="h5-link">
              Back to the website
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

function PasswordField({ value, onChange, show, setShow, autoComplete }: any) {
  return (
    <label className={LBL}>
      Password
      <span className="relative block">
        <input className="h5-input pr-12" type={show ? 'text' : 'password'} autoComplete={autoComplete} placeholder="At least 8 characters" value={value} onChange={onChange} />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center text-[#3B4675]">
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </span>
    </label>
  );
}

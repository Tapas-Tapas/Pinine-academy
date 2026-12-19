import type { User } from './AuthContext';
import type { Exam } from './pinene';

/** Exam access an admin grants each student, each until a date: weekend (live) tests, and
 * practice (PYQ papers and chapter tests). Everyone can browse tests; only these students take them. */
export type AccessKind = 'live' | 'practice';

export const ACCESS_LABEL: Record<AccessKind, string> = {
  live: 'Weekend live tests',
  practice: 'PYQ papers and chapter tests',
};

/** The same names inside a sentence ("access to weekend live tests"). */
export const ACCESS_PHRASE: Record<AccessKind, string> = {
  live: 'weekend live tests',
  practice: 'PYQ papers and chapter tests',
};

export const accessKind = (exam: Pick<Exam, 'kind'>): AccessKind => (exam.kind ? 'practice' : 'live');

/** Today in India as YYYY-MM-DD, the same calendar the server uses for access dates. */
export const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export function accessUntil(user: User | null | undefined, kind: AccessKind): string | null {
  return (kind === 'live' ? user?.live_access_until : user?.practice_access_until) || null;
}

export function hasAccess(user: User | null | undefined, kind: AccessKind): boolean {
  if (user?.role === 'admin') return true;
  const until = accessUntil(user, kind);
  return !!until && until >= todayIST();
}

/** Can take this exam: general access of its kind, or an admin reset that opened this one exam. */
export function canTake(user: User | null | undefined, exam: Pick<Exam, 'id' | 'kind'>): boolean {
  return hasAccess(user, accessKind(exam)) || !!user?.exam_passes?.includes(exam.id);
}

/** "14 Jan 2027" for an access end date. */
export const fmtAccessDate = (d: string) =>
  new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

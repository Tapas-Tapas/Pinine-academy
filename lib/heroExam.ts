import type { Exam } from './pinene';

type Timed = Pick<Exam, 'current_status' | 'start_datetime' | 'end_datetime'>;

const by = (key: 'start_datetime' | 'end_datetime') => (a: Timed, b: Timed) => +new Date(a[key]) - +new Date(b[key]);

/**
 * Which live test goes in the home page hero card.
 *
 * Registration closes when a test opens, so a running test is only useful to students who
 * registered (or are part-way through it). The order is:
 *   1. a live test this student can join, closing soonest first;
 *   2. otherwise the soonest upcoming test, which they can still register for;
 *   3. otherwise a live test anyway, so the card isn't empty.
 *
 * While `deciding` (sign-in or the student's registrations still loading) and a test is live,
 * nothing is picked yet, so a registered student never sees the card swap tests after a moment.
 */
export function pickHeroExam<T extends Timed>(exams: T[], canJoin: (exam: T) => boolean, deciding = false): T | undefined {
  const live = exams.filter((e) => e.current_status === 'ONGOING').sort(by('end_datetime'));
  if (deciding && live.length) return undefined;
  const upcoming = exams.filter((e) => e.current_status === 'UPCOMING').sort(by('start_datetime'));
  return live.find(canJoin) || upcoming[0] || live[0];
}

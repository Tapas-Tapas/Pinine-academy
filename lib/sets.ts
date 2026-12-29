import type { Book } from './pinene';

/**
 * Books are sold only as complete sets, one per student (GET /book-sets).
 * Foundation is for Class 9 and 10; IIT-JEE (PCM) and NEET (PCB) for Class 11 and 12.
 */
export type SetKind = 'foundation' | 'jee' | 'neet';

export interface BookSet {
  id: number;
  kind: SetKind;
  class_level: number;
  name: string;
  subjects: string;
  volumes: number;
  price: string;
}

export const CLASSES = [9, 10, 11, 12] as const;

/** An order of this many sets or more is a bulk order: 75% in advance, 25% on delivery. */
export const BULK_SETS = 10;

export const SET_LOOK: Record<SetKind, { short: string; tone: string; tones: string[]; leaves: string | null }> = {
  foundation: { short: 'Foundation', tone: '#A83C00', tones: ['#C24600', '#E06A00', '#A83C00', '#D95A00'], leaves: null },
  jee: { short: 'IIT-JEE', tone: '#0B3FB0', tones: ['#1B3FA8', '#0B62E0', '#2F55C4', '#0A78D0'], leaves: 'Biology' },
  neet: { short: 'NEET', tone: '#06702F', tones: ['#06702F', '#0E8A43', '#0A7A3A', '#1B9A55'], leaves: 'Mathematics' },
};

export const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology'] as const;

/** Subjects in a set: Foundation has all four; IIT-JEE leaves out Biology, NEET leaves out Mathematics. */
export const setSubjects = (kind: SetKind) => SUBJECTS.filter((s) => s !== SET_LOOK[kind].leaves);

export const kindFor = (cls: number, goal: 'jee' | 'neet'): SetKind => (cls < 11 ? 'foundation' : goal);

/** What to pay before the books are sent: all of it, or 75% (rounded up to a rupee) for a bulk order. */
export function advanceFor(total: number, sets: number) {
  return sets >= BULK_SETS ? Math.ceil(total * 0.75) : total;
}

/** The Books page link that opens the set a book belongs to; null for books outside the sets (solved papers). */
export function setHrefFor(book: Pick<Book, 'category' | 'classLevel' | 'usefulFor' | 'title'>) {
  const m = `${book.classLevel || ''} ${book.usefulFor || ''} ${book.title}`.match(/\b(9|10|11|12)\b/);
  const cls = m ? Number(m[1]) : book.category === 'Class 9–10' ? 9 : null;
  if (!cls) return null;
  if (cls < 11) return `/books?cls=${cls}#pick`;
  const text = `${book.category} ${book.usefulFor || ''} ${book.title}`.toLowerCase();
  // Biology, or a NEET-only book, opens NEET; Physics, Chemistry and Maths for both exams open IIT-JEE.
  const neet = /biolog/.test(text) || (text.includes('neet') && !text.includes('jee'));
  return `/books?cls=${cls}&goal=${neet ? 'neet' : 'jee'}#pick`;
}

/**
 * Pinene Academy – shared site config, view-model helpers and sample data.
 *
 * The Django backend stores books, examinations, notices, orders and users.
 * It does not (yet) store questions, attempts or results, so the test
 * interface, result analysis and question bank use the sample data below.
 * Lists fall back to sample data when the API is unreachable or empty so the
 * site always renders.
 */

/* ------------------------------------------------------------------ */
/* Site config                                                          */
/* ------------------------------------------------------------------ */

export const SITE = {
  name: 'Pinene Academy',
  tagline: 'Publications and mock tests for JEE, NEET and Boards, Classes 9–12.',
  // Fill these in .env.local – placeholders mirror the design.
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || '[YOUR PHONE]',
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '[YOUR EMAIL]',
  address: process.env.NEXT_PUBLIC_CONTACT_ADDRESS || '[YOUR ADDRESS]',
  whatsapp: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, ''),
  freeDeliveryAbove: 500,
};

export function whatsappLink(text?: string) {
  const base = SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}` : 'https://wa.me/';
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export const PUBLIC_NAV = [
  { href: '/', label: 'Home' },
  { href: '/examinations', label: 'Mock Tests' },
  { href: '/books', label: 'Books' },
  { href: '/notices', label: 'Notices' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export const inr = (n: number | string | undefined | null) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

/* ------------------------------------------------------------------ */
/* Books                                                                */
/* ------------------------------------------------------------------ */

export interface Book {
  id: number;
  slug?: string;
  coverColor?: string;
  classLevel?: string;
  title: string;
  author?: string;
  price: number | string;
  mrp?: number;
  category: string; // Class 9 | Class 10 | Class 11 | Class 12 | JEE Prep
  subject: string;
  subtitle?: string;
  usefulFor?: string;
  description?: string;
  image_url?: string;
  isbn?: string;
  pages?: number | null;
  is_bestseller?: boolean;
  inStock?: boolean;
  stock_quantity?: number;
  rating?: number;
  badge?: string;
  group?: 'Solved papers';
}

export type CoverTone = 'ink' | 'mustard' | 'teal' | 'beige' | 'indigo' | 'violet' | 'maroon' | 'mint' | 'navy';

export const COVER_TONES: Record<CoverTone, { bg: string; fg: string; spine: string; label: string }> = {
  ink: { bg: '#111C2E', fg: '#FFFFFF', spine: '#0A1220', label: 'rgba(255,255,255,.7)' },
  mustard: { bg: '#F2B33D', fg: '#1B1408', spine: '#D9962A', label: 'rgba(27,20,8,.65)' },
  teal: { bg: '#0E7466', fg: '#FFFFFF', spine: '#0A5D52', label: 'rgba(255,255,255,.7)' },
  beige: { bg: '#E8E2D4', fg: '#1B2433', spine: '#CFC6B2', label: 'rgba(27,36,51,.6)' },
  indigo: { bg: '#2E3A8C', fg: '#FFFFFF', spine: '#232D70', label: 'rgba(255,255,255,.7)' },
  violet: { bg: '#5B3FE0', fg: '#FFFFFF', spine: '#4630B8', label: 'rgba(255,255,255,.7)' },
  maroon: { bg: '#7A2730', fg: '#FFFFFF', spine: '#5E1D25', label: 'rgba(255,255,255,.7)' },
  mint: { bg: '#CFE8E1', fg: '#13342D', spine: '#B5D8CF', label: 'rgba(19,52,45,.6)' },
  navy: { bg: '#1D3550', fg: '#FFFFFF', spine: '#152A40', label: 'rgba(255,255,255,.7)' },
};

const SUBJECT_TONE: Record<string, CoverTone> = {
  Physics: 'ink',
  Chemistry: 'mustard',
  Mathematics: 'teal',
  Biology: 'beige',
};

function hexRgb(h: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The design's cover palette entry nearest to a colour picked in the admin. */
function nearestTone(hex: string): CoverTone | null {
  const c = hexRgb(hex);
  if (!c) return null;
  let best: CoverTone | null = null;
  let bestD = Infinity;
  for (const [k, v] of Object.entries(COVER_TONES) as [CoverTone, (typeof COVER_TONES)[CoverTone]][]) {
    const t = hexRgb(v.bg)!;
    const d = (t[0] - c[0]) ** 2 + (t[1] - c[1]) ** 2 + (t[2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}

export function coverTone(book: Pick<Book, 'subject' | 'title' | 'id'> & { coverColor?: string }): CoverTone {
  if (book.coverColor) {
    const t = nearestTone(book.coverColor);
    if (t) return t;
  }
  const t = book.title.toLowerCase();
  if (t.includes('jee main solved')) return 'violet';
  if (t.includes('neet solved')) return 'maroon';
  if (t.includes('science explorer')) return 'mint';
  if (t.includes('part 2')) return 'navy';
  if (t.includes('jee math')) return 'beige';
  if (t === 'mathematics') return 'indigo';
  return SUBJECT_TONE[book.subject] || (['ink', 'teal', 'mustard', 'beige'] as CoverTone[])[Number(book.id) % 4];
}

export function hasRealCover(book: Pick<Book, 'image_url'>) {
  const u = book.image_url || '';
  return !!u && !u.includes('unsplash.com');
}

export function bookClassLabel(b: Book) {
  if (b.usefulFor) return b.usefulFor;
  if (b.classLevel) return b.classLevel;
  if (b.category === 'JEE Prep') return 'JEE Main and Advanced';
  return b.category;
}

export function bookFilterKey(b: Book): string[] {
  const keys: string[] = [];
  if (BOOK_CATEGORY_LABEL_SET.has(b.category)) keys.push(b.category);
  if (b.category === 'Class 9' || b.category === 'Class 10') keys.push('Class 9–10');
  if (b.category === 'Class 11' || b.category === 'Class 12') keys.push('Class 11–12');
  const text = `${b.usefulFor || ''} ${b.title} ${b.category}`.toLowerCase();
  if (text.includes('jee')) keys.push('JEE');
  if (text.includes('neet')) keys.push('NEET');
  if (b.group === 'Solved papers' || text.includes('solved')) keys.push('Solved papers');
  return keys;
}

export const SAMPLE_BOOKS: Book[] = [
  { id: 1, title: 'Mastering Physics', subtitle: 'Mechanics, waves and thermodynamics', category: 'Class 11', subject: 'Physics', usefulFor: 'Class 11 · JEE and NEET', price: 599, mrp: 699, rating: 4.7, is_bestseller: true, badge: 'Bestseller', inStock: true, stock_quantity: 120, pages: 640, description: 'Theory, solved examples and graded exercises for Class 11 Physics, written to serve both the board exam and JEE / NEET preparation. Each chapter ends with a linked online chapter test.' },
  { id: 2, title: 'Organic Chemistry', subtitle: 'Organic and inorganic chemistry', category: 'Class 12', subject: 'Chemistry', usefulFor: 'Class 12 · JEE and NEET', price: 649, mrp: 749, rating: 4.6, badge: 'New edition', inStock: true, stock_quantity: 80, pages: 580, description: 'Reaction mechanisms, named reactions and inorganic chemistry for Class 12, updated to the 2026 syllabus.' },
  { id: 3, title: 'Ace Biology', subtitle: 'Cell biology and botany', category: 'Class 11', subject: 'Biology', usefulFor: 'Class 11 · NEET', price: 579, mrp: 649, rating: 4.8, inStock: true, stock_quantity: 64, pages: 512, description: 'NCERT-line-by-line coverage of Class 11 Biology with diagrams, mnemonics and NEET-pattern questions.' },
  { id: 4, title: 'JEE Mathematics', subtitle: 'Theory and 2,000+ problems', category: 'JEE Prep', subject: 'Mathematics', usefulFor: 'JEE Main and Advanced', price: 749, mrp: 849, rating: 4.7, inStock: true, stock_quantity: 40, pages: 820, description: 'Complete JEE Mathematics with 2,000+ problems graded from Main to Advanced level.' },
  { id: 5, title: 'Mathematics', subtitle: 'Geometry and algebra', category: 'Class 10', subject: 'Mathematics', usefulFor: 'Class 10 · Boards', price: 549, mrp: 599, rating: 4.5, inStock: true, stock_quantity: 90, pages: 420, description: 'Board-focused Class 10 Mathematics aligned with NCERT, with board-pattern practice papers.' },
  { id: 6, title: 'Science Explorer', subtitle: 'Physics, chemistry and biology', category: 'Class 9', subject: 'Physics', usefulFor: 'Class 9 · Boards', price: 499, mrp: 549, rating: 4.4, badge: 'Out of stock', inStock: false, stock_quantity: 0, pages: 460, description: 'Class 9 Science in one volume, aligned with NCERT.' },
  { id: 7, title: 'JEE Main Solved Papers', subtitle: 'Shift-wise papers with solutions', category: 'JEE Prep', subject: 'Mathematics', usefulFor: 'Previous year papers · 2019–2025', group: 'Solved papers', price: 449, mrp: 499, rating: 4.8, inStock: true, stock_quantity: 70, pages: 700, description: 'Every JEE Main shift from 2019 to 2025 with detailed solutions.' },
  { id: 8, title: 'NEET Solved Papers', subtitle: 'Year-wise papers with solutions', category: 'Class 12', subject: 'Biology', usefulFor: 'Previous year papers · 2016–2025', group: 'Solved papers', price: 449, mrp: 499, rating: 4.7, inStock: true, stock_quantity: 70, pages: 640, description: 'NEET papers from 2016 to 2025 with year-wise solutions.' },
  { id: 9, title: 'Physics Part 2', subtitle: 'Electrostatics to modern physics', category: 'Class 12', subject: 'Physics', usefulFor: 'Class 12 · Boards', price: 599, mrp: 649, rating: 4.6, inStock: true, stock_quantity: 55, pages: 540, description: 'Complete Class 12 Physics with solved examples, exercises and chapter-wise JEE and NEET PYQs.' },
];

/* ---- Books from the API -------------------------------------------- */

export const BOOK_CATEGORIES = [
  { value: 'class_9_10', label: 'Class 9–10' },
  { value: 'class_11_12', label: 'Class 11–12' },
  { value: 'jee', label: 'JEE' },
  { value: 'neet', label: 'NEET' },
  { value: 'solved_papers', label: 'Solved papers' },
] as const;
const BOOK_CATEGORY_LABEL_SET = new Set<string>(BOOK_CATEGORIES.map((c) => c.label));
export const bookCategoryLabel = (v: string) => BOOK_CATEGORIES.find((c) => c.value === v)?.label || v;
export const bookCategoryValue = (label: string) => BOOK_CATEGORIES.find((c) => c.label === label)?.value || label;

/** Book as the API sends it (GET /books). */
export interface ApiBook {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  class_level: string;
  subject: string;
  useful_for: string;
  author: string;
  edition: string;
  pages: number | null;
  description: string;
  price: string;
  mrp: string;
  in_stock: boolean;
  cover_url: string;
  cover_color: string;
  is_featured: boolean;
  stock?: number;
  is_active?: boolean;
  isbn?: string;
}

export function fromApiBook(b: ApiBook): Book {
  const price = Number(b.price);
  const mrp = Number(b.mrp);
  return {
    id: b.id,
    slug: b.slug,
    title: b.title,
    subtitle: b.subtitle || undefined,
    category: bookCategoryLabel(b.category),
    classLevel: b.class_level || undefined,
    subject: b.subject,
    usefulFor: b.useful_for || b.class_level || undefined,
    author: b.author || undefined,
    pages: b.pages,
    isbn: b.isbn,
    description: b.description || undefined,
    price,
    mrp: mrp > price ? mrp : undefined,
    image_url: b.cover_url || undefined,
    coverColor: b.cover_color,
    inStock: b.in_stock ?? (b.stock ?? 0) > 0,
    stock_quantity: b.stock,
    is_bestseller: b.is_featured,
    badge: b.in_stock === false ? 'Out of stock' : b.is_featured ? 'Bestseller' : undefined,
    group: b.category === 'solved_papers' ? 'Solved papers' : undefined,
  };
}

/** Path to a book's page. */
export const bookHref = (b: Pick<Book, 'id' | 'slug'>) => `/books/${b.slug || b.id}`;

/** Enrich an API book with design-only fields from the matching sample, if any. */
export function enrichBook(b: Book): Book {
  const s = SAMPLE_BOOKS.find((x) => x.title.toLowerCase() === b.title.toLowerCase());
  const price = Number(b.price);
  return {
    ...s,
    ...b,
    price,
    mrp: b.mrp ?? s?.mrp,
    subtitle: b.subtitle ?? s?.subtitle ?? b.description?.split('.')[0],
    usefulFor: b.usefulFor ?? s?.usefulFor,
    rating: b.rating ?? s?.rating,
    badge: b.inStock === false ? 'Out of stock' : b.is_bestseller ? 'Bestseller' : s?.badge,
  };
}

/* ------------------------------------------------------------------ */
/* Examinations                                                         */
/* ------------------------------------------------------------------ */

export type ExamStatus = 'UPCOMING' | 'ONGOING' | 'COMPLETED';
export type ExamCategory = 'live' | 'pyq' | 'practice';

export interface Exam {
  id: number;
  title: string;
  description?: string;
  exam_date: string;
  start_time: string;
  duration_minutes: number;
  start_datetime: string;
  end_datetime: string;
  current_status: ExamStatus;
  is_available?: boolean;
  publication_status?: string;
  is_published?: boolean;
  /** Set for papers that can be taken any time (previous-year and practice). */
  kind?: 'PYQ' | 'PRACTICE';
  category?: ExamCategory;
  exam_type?: string;
  /** Backend status: draft, scheduled, live, closed, published. */
  status?: string;
  difficulty?: string;
  question_count?: number;
  total_marks?: number | null;
  result_mode?: string;
  registration_count?: number;
  results_published_at?: string | null;
  max_attempts?: number;
}

/** Exam as the API sends it (GET /exams, GET /admin/exams). */
export interface ApiExam {
  id: number;
  title: string;
  exam_type: string;
  category: ExamCategory;
  difficulty: string;
  duration_minutes: number;
  opens_at: string | null;
  closes_at: string | null;
  status: string;
  effective_status?: string;
  question_count: number;
  total_marks: number | null;
  result_mode: string;
  instructions: string;
  registration_count?: number;
  results_published_at?: string | null;
  max_attempts?: number;
  shuffle_questions?: boolean;
  shuffle_options?: boolean;
  default_marks?: number;
  default_negative?: number;
}

export const EXAM_TYPES = [
  { value: 'jee_main', label: 'JEE Main', short: 'JEE', tone: 'red', subjects: ['Physics', 'Chemistry', 'Mathematics'] },
  { value: 'jee_advanced', label: 'JEE Advanced', short: 'ADV', tone: 'amber', subjects: ['Physics', 'Chemistry', 'Mathematics'] },
  { value: 'neet', label: 'NEET', short: 'NEET', tone: 'amber', subjects: ['Physics', 'Chemistry', 'Biology'] },
  { value: 'board_9', label: 'Class 9', short: 'C9', tone: 'teal', subjects: ['Science', 'Mathematics'] },
  { value: 'board_10', label: 'Class 10', short: 'C10', tone: 'amber', subjects: ['Science', 'Mathematics'] },
  { value: 'board_11', label: 'Class 11', short: 'C11', tone: 'blue', subjects: ['Physics', 'Chemistry', 'Mathematics'] },
  { value: 'board_12', label: 'Class 12', short: 'C12', tone: 'amber', subjects: ['Physics', 'Chemistry', 'Mathematics'] },
] as const;

export function fromApiExam(e: ApiExam): Exam {
  const st = e.effective_status || e.status;
  const anytime = e.category !== 'live';
  const current: ExamStatus = anytime
    ? 'ONGOING'
    : st === 'live'
      ? 'ONGOING'
      : st === 'closed' || st === 'published'
        ? 'COMPLETED'
        : 'UPCOMING';
  const start = e.opens_at || new Date().toISOString();
  const end = e.closes_at || new Date(new Date(start).getTime() + e.duration_minutes * 60000).toISOString();
  const d = new Date(start);
  return {
    id: e.id,
    title: e.title,
    description: e.instructions,
    exam_date: start.slice(0, 10),
    start_time: d.toTimeString().slice(0, 8),
    duration_minutes: e.duration_minutes,
    start_datetime: start,
    end_datetime: end,
    current_status: current,
    is_available: current === 'ONGOING',
    is_published: e.status !== 'draft',
    publication_status: e.status === 'draft' ? 'DRAFT' : 'PUBLISHED',
    kind: e.category === 'pyq' ? 'PYQ' : e.category === 'practice' ? 'PRACTICE' : undefined,
    category: e.category,
    exam_type: e.exam_type,
    status: st,
    difficulty: e.difficulty,
    question_count: e.question_count,
    total_marks: e.total_marks,
    result_mode: e.result_mode,
    registration_count: e.registration_count,
    results_published_at: e.results_published_at,
    max_attempts: e.max_attempts,
  };
}

export interface ExamMeta {
  type: string; // JEE Main, NEET...
  short: string; // JEE, NEET, ADV, C10
  questions: number;
  marks: number;
  tone: 'red' | 'amber' | 'blue' | 'teal';
  subjects: string[];
}

export function examMeta(exam: string | Pick<Exam, 'title' | 'exam_type' | 'question_count' | 'total_marks' | 'kind'>): ExamMeta {
  if (typeof exam !== 'string' && exam.exam_type) {
    const t = EXAM_TYPES.find((x) => x.value === exam.exam_type);
    const base = examMeta(exam.title);
    return {
      type: exam.kind === 'PRACTICE' ? 'Practice test' : t?.label || base.type,
      short: t?.short || base.short,
      tone: exam.kind === 'PRACTICE' ? 'teal' : ((t?.tone || base.tone) as ExamMeta['tone']),
      questions: exam.question_count ?? 0,
      marks: exam.total_marks ?? 0,
      subjects: [...(t?.subjects || base.subjects)],
    };
  }
  const t = (typeof exam === 'string' ? exam : exam.title).toLowerCase();
  if (t.includes('advanced')) return { type: 'JEE Advanced', short: 'ADV', questions: 51, marks: 180, tone: 'amber', subjects: ['Physics', 'Chemistry', 'Mathematics'] };
  if (t.includes('jee')) return { type: 'JEE Main', short: 'JEE', questions: 75, marks: 300, tone: 'red', subjects: ['Physics', 'Chemistry', 'Mathematics'] };
  if (t.includes('neet')) return { type: 'NEET', short: 'NEET', questions: 200, marks: 720, tone: 'amber', subjects: ['Physics', 'Chemistry', 'Biology'] };
  if (t.includes('class 10') && t.includes('science')) return { type: 'Class 10', short: 'C10', questions: 39, marks: 80, tone: 'amber', subjects: ['Science'] };
  if (t.includes('class 10')) return { type: 'Class 10', short: 'C10', questions: 38, marks: 80, tone: 'amber', subjects: ['Mathematics'] };
  if (t.includes('class 12')) return { type: 'Class 12', short: 'C12', questions: 35, marks: 70, tone: 'amber', subjects: ['Physics'] };
  if (t.includes('chapter')) return { type: 'Chapter test', short: 'CH', questions: 25, marks: 100, tone: 'teal', subjects: ['Physics'] };
  return { type: 'Mock test', short: 'MT', questions: 50, marks: 200, tone: 'blue', subjects: ['General'] };
}

export function fmtDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} hrs ${m} min` : `${h} hr${h > 1 ? 's' : ''}`;
}

export function fmtTime(d: Date) {
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace('am', 'AM').replace('pm', 'PM');
}

export function fmtDay(d: Date) {
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ',');
}

export function dayMonth(iso: string) {
  const d = new Date(iso);
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(),
  };
}

export function examWhen(e: Exam) {
  if (e.kind) return 'Available anytime';
  const start = new Date(e.start_datetime);
  const end = new Date(e.end_datetime);
  if (e.current_status === 'ONGOING') {
    const sameDay = end.toDateString() === new Date().toDateString();
    return `Closes ${sameDay ? 'today' : fmtDay(end)}, ${fmtTime(end)}`;
  }
  if (e.current_status === 'COMPLETED') return `Ended ${fmtDay(end)}`;
  return `${fmtDay(start)} · ${fmtTime(start)}`;
}

function at(daysFromNow: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function mkExam(id: number, title: string, start: Date, minutes: number, status?: ExamStatus, kind?: 'PYQ'): Exam {
  const end = new Date(start.getTime() + minutes * 60000);
  const now = Date.now();
  const derived: ExamStatus = now < start.getTime() ? 'UPCOMING' : now < end.getTime() ? 'ONGOING' : 'COMPLETED';
  return {
    id,
    title,
    description: 'The test has 3 sections. Each MCQ has one correct answer. Numerical answers have no negative marking. Do not refresh the page during the test.',
    exam_date: start.toISOString().slice(0, 10),
    start_time: start.toTimeString().slice(0, 8),
    duration_minutes: minutes,
    start_datetime: start.toISOString(),
    end_datetime: end.toISOString(),
    current_status: status || derived,
    is_available: (status || derived) === 'ONGOING' || kind === 'PYQ',
    is_published: true,
    publication_status: 'PUBLISHED',
    kind,
  };
}

export function sampleExams(): Exam[] {
  const liveStart = at(0, 9);
  return [
    { ...mkExam(104, 'JEE Main Full Mock Test – 04', liveStart, 180, 'ONGOING'), end_datetime: at(0, 21).toISOString() },
    mkExam(202, 'NEET Full Syllabus Mock – 02', at(7, 10), 200, 'UPCOMING'),
    mkExam(301, 'JEE Advanced Paper 1 – Mock 01', at(14, 9), 180, 'UPCOMING'),
    mkExam(410, 'Class 10 Maths – Half-yearly Practice Test', at(13, 11), 180, 'UPCOMING'),
    mkExam(105, 'JEE Main Full Mock Test – 05', at(2, 10), 180, 'UPCOMING'),
    mkExam(103, 'JEE Main Full Mock Test – 03', at(-6, 9), 180, 'COMPLETED'),
  ];
}

export function samplePYQs(): Exam[] {
  const old = at(-30, 9);
  return [
    mkExam(901, 'Class 10 Science – Board Paper 2025', old, 180, 'COMPLETED', 'PYQ'),
    mkExam(902, 'JEE Main 2025 – 22 Jan Shift 1', old, 180, 'COMPLETED', 'PYQ'),
    mkExam(903, 'JEE Main 2024 – Shift 1', old, 180, 'COMPLETED', 'PYQ'),
    mkExam(904, 'NEET 2025 Question Paper', old, 200, 'COMPLETED', 'PYQ'),
    mkExam(905, 'JEE Advanced 2024 – Paper 1', old, 180, 'COMPLETED', 'PYQ'),
  ].map((e) => ({ ...e, current_status: 'ONGOING' as ExamStatus }));
}

/* ------------------------------------------------------------------ */
/* Notices                                                              */
/* ------------------------------------------------------------------ */

export interface Notice {
  id: number;
  title: string;
  short_description: string;
  content: string;
  category: string;
  publish_date: string;
  is_published?: boolean;
  status?: string;
  effective_status?: string;
  expiry_date?: string | null;
  pinned?: boolean;
  attachment_url?: string;
  cta_label?: string;
  cta_link?: string;
  linked_exam_id?: number | null;
}

/** Notice as the API sends it (GET /notices). */
export interface ApiNotice {
  id: number;
  type: string;
  title: string;
  summary: string;
  body: string;
  attachment_url: string;
  cta_label: string;
  cta_link: string;
  pinned: boolean;
  published_at: string | null;
  linked_exam_id?: number | null;
  linked_exam?: number | null;
  status?: string;
  publish_at?: string | null;
  created_at?: string;
}

const NOTICE_TYPE_TO_CATEGORY: Record<string, string> = { exam: 'EXAMINATION', result: 'RESULT', books: 'OTHER', general: 'GENERAL' };
export const noticeCategoryToType = (c: string) =>
  Object.entries(NOTICE_TYPE_TO_CATEGORY).find(([, v]) => v === c)?.[0] || 'general';

export function fromApiNotice(n: ApiNotice): Notice {
  return {
    id: n.id,
    title: n.title,
    short_description: n.summary,
    content: n.body,
    category: n.pinned && n.type === 'general' ? 'IMPORTANT' : NOTICE_TYPE_TO_CATEGORY[n.type] || 'GENERAL',
    publish_date: n.published_at || n.publish_at || n.created_at || new Date().toISOString(),
    is_published: n.status ? n.status === 'published' : true,
    status: n.status,
    pinned: n.pinned,
    attachment_url: n.attachment_url || undefined,
    cta_label: n.cta_label || undefined,
    cta_link: n.cta_link || undefined,
    linked_exam_id: n.linked_exam_id ?? n.linked_exam ?? null,
  };
}

export const NOTICE_TYPES = [
  { value: 'EXAMINATION', label: 'Exam', hint: 'Schedules, changes', cls: 'bg-[#E9ECF8] text-[#2E3A8C]' },
  { value: 'RESULT', label: 'Result', hint: 'Publishes results', cls: 'bg-teal-soft text-teal' },
  { value: 'OTHER', label: 'Books', hint: 'New titles, stock', cls: 'bg-mustard-soft text-mustard-dark' },
  { value: 'GENERAL', label: 'General', hint: 'Anything else', cls: 'bg-paper-2 text-ink' },
] as const;

export function noticeType(category: string) {
  const c = (category || '').toUpperCase();
  if (c === 'IMPORTANT') return { label: 'Important', cls: 'bg-live text-white', filter: 'General' };
  if (c === 'ADMISSION') return { label: 'General', cls: 'bg-paper-2 text-ink', filter: 'General' };
  const t = NOTICE_TYPES.find((x) => x.value === c) || NOTICE_TYPES[3];
  return { label: t.label, cls: t.cls, filter: t.label === 'Exam' ? 'Exams' : t.label === 'Result' ? 'Results' : t.label };
}

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
}

export const SAMPLE_NOTICES: Notice[] = [
  { id: 1, title: 'Result published: JEE Main Mock Test 03', short_description: 'Scores, ranks and topic analysis are on your dashboard.', content: 'Results for JEE Main Mock Test 03 are now published. Sign in to see your score, rank, subject-wise accuracy and the chapters to revise. The toppers list is attached as a PDF.', category: 'RESULT', publish_date: daysAgo(1) },
  { id: 2, title: 'JEE Main Mock Test 05 schedule released', short_description: 'Sunday 10:00 AM to 1:00 PM. Registration is open.', content: 'JEE Main Full Mock Test 05 runs this Sunday from 10:00 AM to 1:00 PM. The test covers the full syllabus: Physics, Chemistry and Mathematics, 75 questions, 300 marks. Register from the Mock Tests page to get a WhatsApp reminder one hour before it opens.', category: 'EXAMINATION', publish_date: daysAgo(2) },
  { id: 3, title: 'Result published: NEET Full Syllabus Mock 01', short_description: 'Top 10 students and cut-off analysis.', content: 'Results for NEET Full Syllabus Mock 01 are live on your dashboard, with the top 10 students and a cut-off analysis.', category: 'RESULT', publish_date: daysAgo(4) },
  { id: 4, title: 'New edition: Class 12 Organic Chemistry', short_description: 'Updated to the 2026 syllabus, now shipping.', content: 'The new edition of Organic Chemistry for Class 12 is updated to the 2026 syllabus and is now shipping. Orders placed today ship within 24 hours.', category: 'OTHER', publish_date: daysAgo(5) },
  { id: 5, title: 'Class 10 board practice papers added', short_description: 'Science and Maths, full-length, with marking scheme.', content: 'Full-length board-pattern practice papers for Class 10 Science and Mathematics are now available under PYQ papers, with the official marking scheme.', category: 'EXAMINATION', publish_date: daysAgo(8) },
  { id: 6, title: 'Office closed on 25 December', short_description: 'Orders placed that day ship on 26 December.', content: 'Our office and warehouse are closed on 25 December. Orders placed that day ship on 26 December. Mock tests run as scheduled.', category: 'GENERAL', publish_date: daysAgo(11) },
];

/* ------------------------------------------------------------------ */
/* Test interface + results (sample – no backend model yet)             */
/* ------------------------------------------------------------------ */

/** Notice as the admin API sends it. */
export interface AdminNotice extends ApiNotice {
  audience: 'public' | 'students' | 'class' | 'target' | 'registrants';
  audience_value: string;
  linked_exam: number | null;
  publish_results: boolean;
  notify_in_app: boolean;
  notify_email: boolean;
  status: 'draft' | 'scheduled' | 'published';
  last_error?: string;
}

export const NOTICE_AUDIENCES = [
  { value: 'public', label: 'Everyone (no sign-in needed)' },
  { value: 'students', label: 'All signed-in students' },
  { value: 'class', label: 'One class' },
  { value: 'target', label: 'JEE or NEET students' },
  { value: 'registrants', label: 'Students registered for the linked exam' },
] as const;

import type { Metadata } from 'next';
import { clip, serverGet } from '@/lib/serverApi';

type ApiExam = { title: string; question_count?: number; duration_minutes?: number; total_marks?: number };

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const e = await serverGet<ApiExam>(`/exams/${encodeURIComponent(params.id)}`);
  if (!e) return { title: 'Mock test' };
  const hrs = e.duration_minutes ? `${+(e.duration_minutes / 60).toFixed(1)} hrs` : '';
  const facts = [e.question_count && `${e.question_count} questions`, hrs, e.total_marks && `${e.total_marks} marks`].filter(Boolean).join(', ');
  return { title: e.title, description: clip(`${e.title}${facts ? `: ${facts}` : ''}. Timed test in the NTA computer-based format with instant analysis.`) };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

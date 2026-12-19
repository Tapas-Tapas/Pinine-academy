import type { Metadata } from 'next';
import { clip, serverGet } from '@/lib/serverApi';

type ApiBook = { title: string; subtitle?: string; description?: string; class_level?: string; subject?: string };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const b = await serverGet<ApiBook>(`/books/${encodeURIComponent(id)}`);
  if (!b) return { title: 'Book' };
  const fallback = `${b.title}${b.subject ? `, ${b.subject}` : ''}${b.class_level ? ` for ${b.class_level}` : ''}. A Pinene Academy book with matching online tests.`;
  return { title: b.title, description: clip(b.description || b.subtitle || fallback) };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

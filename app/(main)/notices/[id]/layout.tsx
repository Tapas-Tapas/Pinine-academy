import type { Metadata } from 'next';
import { clip, serverGet } from '@/lib/serverApi';

type ApiNotice = { title: string; summary?: string; body?: string };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const n = await serverGet<ApiNotice>(`/notices/${encodeURIComponent(id)}`);
  if (!n) return { title: 'Notice' };
  return { title: n.title, description: clip(n.summary || n.body || n.title) };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

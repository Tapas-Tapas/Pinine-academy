import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Notice board', template: '%s · Pinene Academy' },
  description: 'Exam schedules, results and book updates from Pinene Academy.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

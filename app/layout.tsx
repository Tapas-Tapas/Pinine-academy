import type { Metadata, Viewport } from 'next';
import { Inter, Outfit } from 'next/font/google';
import './globals.css';
import Providers from './providers';
import { ScrollManager } from '@/components/pa/ScrollManager';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', weight: ['500', '600', '700', '800'], display: 'swap' });

export const metadata: Metadata = {
  title: {
    default: 'Pinene Academy – Books and mock tests for JEE, NEET and Boards',
    template: '%s · Pinene Academy',
  },
  description:
    'Exam-focused publications for Classes 9–12, plus timed mock tests and previous-year papers in the NTA computer-based format, with instant results and topic-wise analysis.',
};

export const viewport: Viewport = {
  themeColor: '#161A47',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${outfit.variable}`}>
      <body className="min-h-screen">
        <ScrollManager />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

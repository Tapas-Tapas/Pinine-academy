import type { Metadata, Viewport } from 'next';
import { Instrument_Sans, Inter, Inter_Tight, Kalam, Outfit, Playball } from 'next/font/google';
import './globals.css';
import Providers from './providers';
import { ScrollManager } from '@/components/pa/ScrollManager';

// Site type: Instrument Sans headings, Inter Tight text, Outfit for the logo word, Kalam and Playball for the hand-drawn notes.
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', weight: ['700', '800'], display: 'swap' });
// Inter: the footer only, as in the design.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', weight: ['400', '600'], display: 'swap' });
const instrument = Instrument_Sans({ subsets: ['latin'], variable: '--font-instrument', axes: ['wdth'], display: 'swap' });
const interTight = Inter_Tight({ subsets: ['latin'], variable: '--font-inter-tight', weight: ['400', '500', '600', '700'], display: 'swap' });
const kalam = Kalam({ subsets: ['latin'], variable: '--font-kalam', weight: '700', display: 'swap' });
const playball = Playball({ subsets: ['latin'], variable: '--font-playball', weight: '400', display: 'swap' });

export const metadata: Metadata = {
  title: {
    default: 'Pinene Academy – Books and mock tests for JEE, NEET and Boards',
    template: '%s · Pinene Academy',
  },
  description:
    'Exam-focused publications for Classes 9–12, plus timed mock tests and previous-year papers in the NTA computer-based format, with instant results and topic-wise analysis.',
};

export const viewport: Viewport = {
  themeColor: '#0B1F6B',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${outfit.variable} ${instrument.variable} ${interTight.variable} ${kalam.variable} ${playball.variable}`}>
      <body className="min-h-screen">
        <ScrollManager />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

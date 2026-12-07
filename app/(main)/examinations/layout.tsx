import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: 'Mock tests and previous-year papers', template: '%s · Pinene Academy' },
  description: 'Live mock tests, previous-year papers and practice tests for JEE, NEET and Boards in the NTA computer-based format.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
